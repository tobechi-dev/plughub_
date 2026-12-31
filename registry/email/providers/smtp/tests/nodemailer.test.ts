import { EmailError } from '@plughub_/email'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createNodemailerTransport } from '../src/transports/nodemailer.js'

const state = vi.hoisted(() => ({
  createOptions: [] as Array<Record<string, unknown>>,
  createError: null as unknown,
  sendMailCalls: [] as Array<Record<string, unknown>>,
  sendImpl: null as null | ((message: Record<string, unknown>) => Promise<unknown>),
  closeCount: 0,
}))

vi.mock('nodemailer', () => ({
  default: {
    createTransport(options: Record<string, unknown>) {
      state.createOptions.push(options)
      if (state.createError) throw state.createError
      return {
        sendMail(message: Record<string, unknown>) {
          state.sendMailCalls.push(message)
          if (state.sendImpl) return state.sendImpl(message)
          return Promise.resolve({ messageId: '<msg-1@test.local>' })
        },
        close() {
          state.closeCount += 1
        },
      }
    },
  },
}))

const validConfig = {
  host: 'smtp.example.com',
  port: 2525,
  user: 'user',
  password: 'password',
  secure: false,
  timeoutMs: 1000,
}

const attachmentContent = Buffer.from('hello attachment').toString('base64')

const mail = {
  from: '"Sender" <from@example.com>',
  to: ['"Recipient" <to@example.com>'],
  cc: ['cc@example.com'],
  bcc: ['bcc@example.com'],
  replyTo: 'reply@example.com',
  subject: 'Hello',
  text: 'Hello world',
  html: '<p>Hello world</p>',
  headers: { 'X-Trace': 'trace-1' },
  tags: ['welcome'],
  attachments: [
    {
      filename: 'note.txt',
      contentType: 'text/plain',
      content: attachmentContent,
      cid: 'cid-1',
    },
  ],
}

describe('createNodemailerTransport', () => {
  beforeEach(() => {
    state.createOptions.length = 0
    state.createError = null
    state.sendMailCalls.length = 0
    state.sendImpl = null
    state.closeCount = 0
  })

  it('resolves config, passes TLS/timeout options, and maps fields with base64 attachments', async () => {
    const transport = createNodemailerTransport({
      ...validConfig,
      secure: true,
      requireTLS: true,
    })

    const result = await transport.send(mail)

    expect(result).toEqual({ id: '<msg-1@test.local>' })
    expect(state.createOptions).toHaveLength(1)
    expect(state.createOptions[0]).toEqual({
      host: 'smtp.example.com',
      port: 2525,
      secure: true,
      requireTLS: true,
      connectionTimeout: 1000,
      greetingTimeout: 1000,
      socketTimeout: 1000,
      auth: { user: 'user', pass: 'password' },
    })
    expect(state.sendMailCalls).toHaveLength(1)
    const message = state.sendMailCalls[0]
    if (!message) throw new Error('Expected a sendMail call')
    expect(message).toMatchObject({
      from: mail.from,
      to: '"Recipient" <to@example.com>',
      cc: 'cc@example.com',
      bcc: 'bcc@example.com',
      replyTo: 'reply@example.com',
      subject: 'Hello',
      text: 'Hello world',
      html: '<p>Hello world</p>',
      headers: { 'X-Trace': 'trace-1' },
      attachments: [
        {
          filename: 'note.txt',
          contentType: 'text/plain',
          content: attachmentContent,
          encoding: 'base64',
          cid: 'cid-1',
        },
      ],
    })
    expect(message).not.toHaveProperty('tags')
    expect(state.closeCount).toBeGreaterThanOrEqual(1)
  })

  it('rejects invalid config before creating a transporter', () => {
    expect(() => createNodemailerTransport({ ...validConfig, port: 0 })).toThrowError(/SMTP_PORT/)
    expect(() => createNodemailerTransport({ ...validConfig, host: '' })).toThrowError(/SMTP_HOST/)
    expect(() =>
      createNodemailerTransport({ ...validConfig, secure: 'maybe' as unknown as boolean }),
    ).toThrowError(/SMTP_SECURE/)
    expect(() => createNodemailerTransport({ ...validConfig, timeoutMs: 0 })).toThrowError(
      /SMTP_TIMEOUT_MS/,
    )
    expect(() => createNodemailerTransport({ ...validConfig, maxRetries: 6 })).toThrowError(
      /SMTP_MAX_RETRIES/,
    )
    expect(() => createNodemailerTransport({ ...validConfig, retryBaseDelayMs: -1 })).toThrowError(
      /SMTP_RETRY_BASE_DELAY_MS/,
    )
    expect(state.createOptions).toHaveLength(0)
  })

  it('rejects an invalid message id response with a typed error', async () => {
    for (const info of [{ messageId: '' }, { messageId: '   ' }, { messageId: 123 }, {}]) {
      state.sendImpl = async () => info
      const transport = createNodemailerTransport(validConfig)
      const error = await transport.send(mail).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('provider_invalid_response')
      expect(state.closeCount).toBeGreaterThanOrEqual(1)
    }
  })

  it('classifies authentication failures as sanitized rejections without retrying', async () => {
    state.sendImpl = async () => {
      throw Object.assign(new Error('535 Authentication failed: provider-secret-detail'), {
        code: 'EAUTH',
        responseCode: 535,
      })
    }
    const transport = createNodemailerTransport({
      ...validConfig,
      maxRetries: 2,
      retryBaseDelayMs: 0,
    })
    const error = await transport.send(mail).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_rejected')
    expect((error as EmailError).retryable).toBe(false)
    expect((error as EmailError).providerStatus).toBe(535)
    expect((error as EmailError).message).not.toContain('provider-secret-detail')
    expect(state.sendMailCalls).toHaveLength(1)
    expect(state.createOptions).toHaveLength(1)
  })

  it('retries transient SMTP failures up to maxRetries', async () => {
    let attempt = 0
    state.sendImpl = async () => {
      attempt += 1
      if (attempt === 1) {
        throw Object.assign(new Error('450 temporary failure'), { responseCode: 450 })
      }
      return { messageId: '<msg-after-retry@test.local>' }
    }
    const transport = createNodemailerTransport({
      ...validConfig,
      maxRetries: 1,
      retryBaseDelayMs: 0,
    })

    const result = await transport.send(mail)

    expect(result.id).toBe('<msg-after-retry@test.local>')
    expect(state.sendMailCalls).toHaveLength(2)
    expect(state.createOptions).toHaveLength(2)
  })

  it('stops after maxRetries on transient failures', async () => {
    state.sendImpl = async () => {
      throw Object.assign(new Error('450 temporary failure'), { responseCode: 450 })
    }
    const transport = createNodemailerTransport({
      ...validConfig,
      maxRetries: 1,
      retryBaseDelayMs: 0,
    })

    const error = await transport.send(mail).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_unavailable')
    expect((error as EmailError).retryable).toBe(true)
    expect((error as EmailError).providerStatus).toBe(450)
    expect(state.sendMailCalls).toHaveLength(2)
  })

  it('classifies permanent recipient rejection and temporary/network failures', async () => {
    state.sendImpl = async () => {
      throw Object.assign(new Error('550 User unknown'), {
        responseCode: 550,
        command: 'RCPT TO',
      })
    }
    const rejectedTransport = createNodemailerTransport(validConfig)
    const rejected = await rejectedTransport.send(mail).catch((e: unknown) => e)
    expect(rejected).toBeInstanceOf(EmailError)
    expect((rejected as EmailError).code).toBe('provider_rejected')
    expect((rejected as EmailError).providerStatus).toBe(550)
    expect((rejected as EmailError).message).toBe('SMTP server rejected one or more recipients')

    state.sendImpl = async () => {
      throw Object.assign(new Error('450 temporary failure'), { responseCode: 450 })
    }
    const temporaryTransport = createNodemailerTransport(validConfig)
    const temporary = await temporaryTransport.send(mail).catch((e: unknown) => e)
    expect(temporary).toBeInstanceOf(EmailError)
    expect((temporary as EmailError).code).toBe('provider_unavailable')
    expect((temporary as EmailError).providerStatus).toBe(450)

    state.sendImpl = async () => {
      throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
    }
    const networkTransport = createNodemailerTransport(validConfig)
    const network = await networkTransport.send(mail).catch((e: unknown) => e)
    expect(network).toBeInstanceOf(EmailError)
    expect((network as EmailError).code).toBe('provider_unavailable')

    state.sendImpl = async () => {
      throw new Error('unexpected')
    }
    const otherTransport = createNodemailerTransport(validConfig)
    const other = await otherTransport.send(mail).catch((e: unknown) => e)
    expect(other).toBeInstanceOf(EmailError)
    expect((other as EmailError).code).toBe('provider_error')
  })

  it('times out a hung sendMail and closes the transporter', async () => {
    state.sendImpl = () => new Promise(() => {})
    const transport = createNodemailerTransport({
      ...validConfig,
      timeoutMs: 25,
      maxRetries: 0,
    })
    const started = Date.now()

    const error = await transport.send(mail).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_timeout')
    expect((error as EmailError).retryable).toBe(true)
    expect(Date.now() - started).toBeLessThan(1000)
    expect(state.closeCount).toBeGreaterThanOrEqual(1)
  })

  it('rejects pre-aborted requests without sending', async () => {
    const transport = createNodemailerTransport(validConfig)
    const controller = new AbortController()
    controller.abort()

    const error = await transport.send(mail, { signal: controller.signal }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect(state.sendMailCalls).toHaveLength(0)
    expect(state.createOptions).toHaveLength(0)
  })

  it('aborts an in-flight send and closes the transporter', async () => {
    state.sendImpl = () => new Promise(() => {})
    const transport = createNodemailerTransport(validConfig)
    const controller = new AbortController()
    const started = Date.now()
    const pending = transport.send(mail, { signal: controller.signal })
    setTimeout(() => controller.abort(), 10)

    const error = await pending.catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect(Date.now() - started).toBeLessThan(1000)
    expect(state.closeCount).toBeGreaterThanOrEqual(1)
  })

  it('cleans up the request signal and classifies synchronous transporter construction failures', async () => {
    const abortListeners = new Set<EventListenerOrEventListenerObject>()
    const fakeSignal = {
      aborted: false,
      reason: undefined,
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        if (type === 'abort') abortListeners.add(listener)
      },
      removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        if (type === 'abort') abortListeners.delete(listener)
      },
    } as unknown as AbortSignal
    state.createError = Object.assign(new Error('connect ECONNREFUSED'), {
      code: 'ECONNREFUSED',
    })
    const transport = createNodemailerTransport(validConfig)

    const error = await transport.send(mail, { signal: fakeSignal }).catch((e: unknown) => e)

    expect(state.createOptions).toHaveLength(1)
    expect(state.closeCount).toBe(0)
    expect(abortListeners.size).toBe(0)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_unavailable')
  })
})
