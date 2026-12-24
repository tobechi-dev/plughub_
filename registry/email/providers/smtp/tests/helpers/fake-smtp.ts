import net from 'node:net'

export interface CapturedSmtpMessage {
  raw: string
  mailFrom: string | undefined
  rcptTo: string[]
  authenticated: boolean
  authUser?: string
}

export interface FakeSmtpOptions {
  /** Advertise AUTH PLAIN LOGIN and require it before MAIL FROM. Default true. */
  auth?: boolean
  /** Reject authentication with 535. */
  failAuth?: boolean
  /** Reject RCPT TO with 550. */
  rejectRcpt?: boolean
  /** Reject DATA with 554. */
  rejectData?: boolean
  /** Send no greeting (client hangs waiting for it). */
  silent?: boolean
  /** Greet with a non-SMTP response. */
  garbage?: boolean
  /** Send a malformed/truncated 250 response to EHLO. */
  malformedEhlo?: boolean
  /** Destroy socket when DATA finishes instead of replying. */
  dropOnData?: boolean
}

interface Session {
  buffer: string
  mode: 'command' | 'data' | 'auth-user' | 'auth-pass'
  dataLines: string[]
  mailFrom?: string
  rcptTo: string[]
  authenticated: boolean
  authUser?: string
  pendingAuthUser?: string
}

export class FakeSmtpServer {
  private server: net.Server
  private sockets = new Set<net.Socket>()
  private options: Required<FakeSmtpOptions>
  public messages: CapturedSmtpMessage[] = []
  public authAttempts = 0
  public connectionCount = 0
  public port = 0

  constructor(options: FakeSmtpOptions = {}) {
    this.options = {
      auth: options.auth ?? true,
      failAuth: options.failAuth ?? false,
      rejectRcpt: options.rejectRcpt ?? false,
      rejectData: options.rejectData ?? false,
      silent: options.silent ?? false,
      garbage: options.garbage ?? false,
      malformedEhlo: options.malformedEhlo ?? false,
      dropOnData: options.dropOnData ?? false,
    }
    this.server = net.createServer((socket) => this.handleConnection(socket))
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve) => {
      this.server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = this.server.address()
    if (!address || typeof address === 'string') throw new Error('No fake SMTP port')
    this.port = address.port
  }

  reset(): void {
    this.messages = []
    this.authAttempts = 0
    this.connectionCount = 0
  }

  destroyAll(): void {
    for (const socket of this.sockets) socket.destroy()
    this.sockets.clear()
  }

  async close(): Promise<void> {
    this.destroyAll()
    await new Promise<void>((resolve) => this.server.close(() => resolve()))
  }

  private handleConnection(socket: net.Socket): void {
    this.sockets.add(socket)
    this.connectionCount += 1
    socket.on('close', () => this.sockets.delete(socket))
    socket.on('error', () => {})

    if (this.options.silent) return
    if (this.options.garbage) {
      socket.write('THIS IS NOT SMTP\r\n')
      socket.end()
      return
    }

    socket.write('220 fake-smtp.local ESMTP audit\r\n')

    const session: Session = {
      buffer: '',
      mode: 'command',
      dataLines: [],
      rcptTo: [],
      authenticated: false,
    }

    socket.on('data', (chunk) => {
      session.buffer += chunk.toString('utf8')
      let index = session.buffer.indexOf('\n')
      while (index !== -1) {
        const line = session.buffer.slice(0, index).replace(/\r$/, '')
        session.buffer = session.buffer.slice(index + 1)
        this.handleLine(socket, session, line)
        if (socket.destroyed) return
        index = session.buffer.indexOf('\n')
      }
    })
  }

  private handleLine(socket: net.Socket, session: Session, line: string): void {
    if (session.mode === 'data') {
      if (line === '.') {
        const raw = session.dataLines.join('\r\n')
        if (this.options.dropOnData) {
          socket.destroy()
          return
        }
        if (this.options.rejectData) {
          socket.write('554 5.7.1 Transaction failed\r\n')
        } else {
          this.messages.push({
            raw,
            mailFrom: session.mailFrom,
            rcptTo: [...session.rcptTo],
            authenticated: session.authenticated,
            authUser: session.authUser,
          })
          socket.write('250 2.0.0 Ok: queued as <fake-smtp-id>\r\n')
        }
        session.mode = 'command'
        session.dataLines = []
        session.mailFrom = undefined
        session.rcptTo = []
        return
      }
      // Undo SMTP dot-stuffing for inspection.
      session.dataLines.push(line.startsWith('..') ? line.slice(1) : line)
      return
    }

    if (session.mode === 'auth-user') {
      session.pendingAuthUser = Buffer.from(line, 'base64').toString('utf8')
      session.mode = 'auth-pass'
      socket.write('334 UGFzc3dvcmQ6\r\n')
      return
    }

    if (session.mode === 'auth-pass') {
      const password = Buffer.from(line, 'base64').toString('utf8')
      const user = session.pendingAuthUser ?? ''
      this.finishAuth(socket, session, user, password)
      return
    }

    const upper = line.toUpperCase()

    if (upper.startsWith('EHLO')) {
      if (this.options.malformedEhlo) {
        socket.write('250-WHAT\r\n')
        return
      }
      const lines = ['250-fake-smtp.local greets you']
      if (this.options.auth) lines.push('250-AUTH PLAIN LOGIN')
      lines.push('250-8BITMIME')
      lines.push('250 SIZE 52428800')
      socket.write(`${lines.join('\r\n')}\r\n`)
      return
    }

    if (upper.startsWith('HELO')) {
      socket.write('250 fake-smtp.local\r\n')
      return
    }

    if (upper.startsWith('AUTH PLAIN')) {
      const rest = line.slice('AUTH PLAIN'.length).trim()
      if (!rest) {
        socket.write('334 \r\n')
        return
      }
      const decoded = Buffer.from(rest, 'base64').toString('utf8')
      const parts = decoded.split('\0')
      const user = parts[1] ?? ''
      const password = parts[2] ?? ''
      this.finishAuth(socket, session, user, password)
      return
    }

    if (upper.startsWith('AUTH LOGIN')) {
      session.mode = 'auth-user'
      socket.write('334 VXNlcm5hbWU6\r\n')
      return
    }

    if (upper.startsWith('MAIL FROM')) {
      if (this.options.auth && !session.authenticated) {
        socket.write('530 5.7.0 Authentication required\r\n')
        return
      }
      session.mailFrom = extractAngles(line)
      socket.write('250 2.1.0 OK\r\n')
      return
    }

    if (upper.startsWith('RCPT TO')) {
      if (this.options.rejectRcpt) {
        socket.write('550 5.1.1 Recipient address rejected: User unknown\r\n')
        return
      }
      const address = extractAngles(line)
      if (address) session.rcptTo.push(address)
      socket.write('250 2.1.5 OK\r\n')
      return
    }

    if (upper === 'DATA') {
      session.mode = 'data'
      session.dataLines = []
      socket.write('354 End data with <CR><LF>.<CR><LF>\r\n')
      return
    }

    if (upper === 'QUIT') {
      socket.write('221 2.0.0 Bye\r\n')
      socket.end()
      return
    }

    if (upper === 'RSET' || upper === 'NOOP') {
      socket.write('250 2.0.0 OK\r\n')
      return
    }

    socket.write('502 5.5.2 Command not implemented\r\n')
  }

  private finishAuth(socket: net.Socket, session: Session, user: string, password: string): void {
    this.authAttempts += 1
    if (this.options.failAuth || user !== 'audit-user' || password !== 'audit-password') {
      socket.write('535 5.7.8 Authentication credentials invalid\r\n')
      session.mode = 'command'
      return
    }
    session.authenticated = true
    session.authUser = user
    session.mode = 'command'
    socket.write('235 2.7.0 Authentication successful\r\n')
  }
}

function extractAngles(line: string): string | undefined {
  const match = line.match(/<([^>]*)>/)
  return match?.[1]
}
