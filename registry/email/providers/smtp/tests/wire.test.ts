import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createEmailService, EmailError } from '../src/index.js'
import { FakeSmtpServer } from './helpers/fake-smtp.js'

function decodeBase64MimeParts(raw: string): Buffer[] {
  const results: Buffer[] = []
  for (const chunk of raw.split(/\r?\n--/)) {
    if (!/Content-Transfer-Encoding:\s*base64/i.test(chunk)) continue
    const separator = chunk.search(/\r?\n\r?\n/)
    if (separator === -1) continue
    const body = chunk.slice(separator).replace(/^\r?\n\r?\n/, '')
    const cleaned = body.replace(/\r?\n/g, '').trim()
    if (cleaned.length > 0) results.push(Buffer.from(cleaned, 'base64'))
  }
  return results
}

describe('SMTP wire-level attachment encoding', () => {
  let server: FakeSmtpServer

  beforeEach(async () => {
    server = new FakeSmtpServer()
    await server.start()
  })

  afterEach(async () => {
    await server.close()
  })

  it('delivers exact text and binary attachment bytes with inline contentId', async () => {
    const email = createEmailService({
      host: '127.0.0.1',
      port: server.port,
      user: 'audit-user',
      password: 'audit-password',
      secure: false,
    })

    const textBytes = Buffer.from('hello attachment')
    const binaryBytes = Buffer.from([0, 1, 2, 127, 128, 254, 255])
    const result = await email.sendEmail({
      from: { address: 'sender@example.com', name: 'Sender' },
      to: [{ address: 'recipient@example.com' }],
      subject: 'Attachment test',
      text: 'See attached',
      attachments: [
        {
          filename: 'note.txt',
          contentType: 'text/plain',
          content: textBytes.toString('base64'),
        },
        {
          filename: 'blob.bin',
          contentType: 'application/octet-stream',
          content: binaryBytes.toString('base64'),
          contentId: 'cid-blob',
        },
      ],
    })

    expect(result.status).toBe('sent')
    expect(server.messages).toHaveLength(1)
    const message = server.messages[0]
    expect(message).toBeDefined()
    const raw = message?.raw ?? ''
    expect(raw).toContain('note.txt')
    expect(raw).toContain('blob.bin')
    expect(raw).toContain('cid-blob')

    const decodedParts = decodeBase64MimeParts(raw)
    expect(decodedParts.some((part) => part.equals(textBytes))).toBe(true)
    expect(decodedParts.some((part) => part.equals(binaryBytes))).toBe(true)
    expect(
      decodedParts.some((part) => part.equals(Buffer.from(textBytes.toString('base64')))),
    ).toBe(false)
  })

  it('fails within the configured timeout when the SMTP server never greets', async () => {
    const silentServer = new FakeSmtpServer({ silent: true })
    await silentServer.start()
    try {
      const email = createEmailService({
        host: '127.0.0.1',
        port: silentServer.port,
        user: 'audit-user',
        password: 'audit-password',
        secure: false,
        timeoutMs: 100,
        maxRetries: 0,
      })

      const started = Date.now()
      const error = await email
        .sendEmail({
          from: { address: 'sender@example.com' },
          to: [{ address: 'recipient@example.com' }],
          subject: 'Timeout test',
          text: 'Hello',
        })
        .catch((e: unknown) => e)

      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('provider_timeout')
      expect((error as EmailError).retryable).toBe(true)
      expect(Date.now() - started).toBeLessThan(2000)
    } finally {
      await silentServer.close()
    }
  })
})
