import { createEmailServiceFromTransport, createInMemoryStore, EmailError } from '@plughub_/email'
import type { OutgoingMail, Transport, TransportSendOptions } from '@plughub_/email/provider'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmailApp } from '../src/index.js'

const validPayload = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
}

const base64Hello = Buffer.from('hello attachment').toString('base64')

interface FakeTransport extends Transport {
  sent: OutgoingMail[]
  sendOptions: Array<TransportSendOptions | undefined>
  failNext: unknown
}

function createFakeTransport(): FakeTransport {
  const sent: OutgoingMail[] = []
  const sendOptions: Array<TransportSendOptions | undefined> = []
  let counter = 0
  return {
    sent,
    sendOptions,
    failNext: null,
    async send(mail, options) {
      sendOptions.push(options)
      if (this.failNext) {
        const error = this.failNext
        this.failNext = null
        throw error
      }
      sent.push(mail)
      counter += 1
      return { id: `<fake-${counter}@plughub.local>` }
    },
  }
}

function post(app: Hono, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request('/emails', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )
}

describe('email Hono app contract', () => {
  let app: Hono
  let transport: FakeTransport

  beforeEach(() => {
    transport = createFakeTransport()
    app = createEmailApp(
      createEmailServiceFromTransport(transport, { store: createInMemoryStore() }),
    )
  })

  it('exposes GET /health', async () => {
    const res = await app.request('/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  describe('POST /emails', () => {
    it('returns 202 with a SendEmailResult for a valid payload', async () => {
      const res = await post(app, validPayload)

      expect(res.status).toBe(202)
      const body = (await res.json()) as Record<string, unknown>
      expect(body.id).toEqual(expect.any(String))
      expect(body.status).toBe('sent')
      expect(body.createdAt).toEqual(expect.any(String))
    })

    it('forwards all schema fields and escaped display names to the transport', async () => {
      const res = await post(app, {
        from: { address: 'from@example.com', name: 'Audrey "A" \\ B' },
        to: [{ address: 'to@example.com', name: 'Recipient' }],
        cc: [{ address: 'cc@example.com' }],
        bcc: [{ address: 'bcc@example.com', name: 'Hidden' }],
        replyTo: { address: 'reply@example.com' },
        subject: 'Hello',
        text: 'plain body',
        html: '<p>html body</p>',
        headers: { 'X-Trace': 'trace-123' },
        tags: ['welcome', 'transactional'],
        attachments: [
          {
            filename: 'note.txt',
            contentType: 'text/plain',
            content: base64Hello,
            contentId: 'cid-note',
          },
        ],
      })

      expect(res.status).toBe(202)
      expect(transport.sent).toHaveLength(1)
      const mail = transport.sent[0]
      expect(mail?.from).toBe('"Audrey \\"A\\" \\\\ B" <from@example.com>')
      expect(mail?.to).toEqual(['"Recipient" <to@example.com>'])
      expect(mail?.cc).toEqual(['cc@example.com'])
      expect(mail?.bcc).toEqual(['"Hidden" <bcc@example.com>'])
      expect(mail?.replyTo).toBe('reply@example.com')
      expect(mail?.headers).toEqual({ 'X-Trace': 'trace-123' })
      expect(mail?.tags).toEqual(['welcome', 'transactional'])
      expect(mail?.attachments).toEqual([
        {
          filename: 'note.txt',
          contentType: 'text/plain',
          content: base64Hello,
          cid: 'cid-note',
        },
      ])
    })

    it.each([
      ['missing sender', { subject: 'No sender' }],
      ['invalid sender', { ...validPayload, from: { address: 'not-an-email' } }],
      ['empty recipient list', { ...validPayload, to: [] }],
      ['invalid recipient', { ...validPayload, to: [{ address: 'bad@' }] }],
      ['CRLF in subject', { ...validPayload, subject: 'Hello\r\nBcc: injected@example.com' }],
      ['control char in subject', { ...validPayload, subject: 'Hello\u0000' }],
      [
        'angle bracket in display name',
        { ...validPayload, from: { address: 'from@example.com', name: 'X <evil@example.com>' } },
      ],
      [
        'empty display name',
        { ...validPayload, from: { address: 'from@example.com', name: '   ' } },
      ],
      [
        'CRLF in display name',
        {
          ...validPayload,
          from: { address: 'from@example.com', name: 'Sender\r\nX-Injected: yes' },
        },
      ],
      ['invalid custom header name', { ...validPayload, headers: { 'X Bad': 'value' } }],
      [
        'CRLF in custom header value',
        { ...validPayload, headers: { 'X-Trace': 'ok\r\nBcc: injected@example.com' } },
      ],
      ['reserved header name', { ...validPayload, headers: { Bcc: 'injected@example.com' } }],
      ['reserved content header', { ...validPayload, headers: { 'Content-Type': 'text/html' } }],
      [
        'invalid base64 attachment',
        {
          ...validPayload,
          attachments: [{ filename: 'a.txt', contentType: 'text/plain', content: 'not base64!' }],
        },
      ],
      [
        'attachment path separator',
        {
          ...validPayload,
          attachments: [{ filename: '../a.txt', contentType: 'text/plain', content: base64Hello }],
        },
      ],
      [
        'attachment control char',
        {
          ...validPayload,
          attachments: [
            { filename: 'a\r\nb.txt', contentType: 'text/plain', content: base64Hello },
          ],
        },
      ],
      [
        'attachment contentType CRLF',
        {
          ...validPayload,
          attachments: [
            { filename: 'a.txt', contentType: 'text/plain\r\nX: y', content: base64Hello },
          ],
        },
      ],
      [
        'attachment contentId angle bracket',
        {
          ...validPayload,
          attachments: [
            {
              filename: 'a.txt',
              contentType: 'text/plain',
              content: base64Hello,
              contentId: '<cid>',
            },
          ],
        },
      ],
    ])('returns 400 before transport for %s', async (_name, payload) => {
      const res = await post(app, payload)
      expect(res.status).toBe(400)
      const body = (await res.json()) as { error: { code: string; message: string } }
      expect(body.error.code).toBe('invalid_request')
      expect(transport.sent).toHaveLength(0)
    })

    it('caps custom header count and value length', async () => {
      const headers: Record<string, string> = {}
      for (let i = 0; i < 51; i += 1) headers[`X-H-${i}`] = 'ok'
      const tooMany = await post(app, { ...validPayload, headers })
      expect(tooMany.status).toBe(400)

      const tooLong = await post(app, {
        ...validPayload,
        headers: { 'X-Long': 'a'.repeat(4097) },
      })
      expect(tooLong.status).toBe(400)
      expect(transport.sent).toHaveLength(0)
    })

    it('returns 400 on malformed JSON', async () => {
      const res = await post(app, 'not json')
      expect(res.status).toBe(400)
      const body = (await res.json()) as { error: { code: string; message: string } }
      expect(body.error).toEqual({
        code: 'invalid_json',
        message: 'Request body is not valid JSON',
      })
    })

    it('returns a sanitized 500 when the transport throws an unexpected error', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        transport.failNext = new Error('SMTP connection refused: upstream-secret')

        const res = await post(app, validPayload)

        expect(res.status).toBe(500)
        const body = (await res.json()) as { error: { code: string; message: string } }
        expect(body.error.code).toBe('provider_error')
        expect(body.error.message).toBe('Email provider request failed')
        expect(JSON.stringify(body)).not.toContain('upstream-secret')
        expect(consoleError).toHaveBeenCalledWith('Email provider request failed', {
          code: 'internal_error',
          providerStatus: undefined,
        })
      } finally {
        consoleError.mockRestore()
      }
    })

    it('maps typed provider errors to sanitized HTTP responses', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        transport.failNext = new EmailError('Resend API request failed: upstream-secret-body', {
          code: 'provider_unavailable',
          providerStatus: 503,
          retryable: true,
        })
        const unavailable = await post(app, validPayload)
        expect(unavailable.status).toBe(502)
        const unavailableBody = (await unavailable.json()) as {
          error: { code: string; message: string }
        }
        expect(unavailableBody.error).toEqual({
          code: 'provider_unavailable',
          message: 'Email provider is temporarily unavailable',
        })
        expect(JSON.stringify(unavailableBody)).not.toContain('upstream-secret')
        expect(consoleError).toHaveBeenCalledWith('Email provider request failed', {
          code: 'provider_unavailable',
          providerStatus: 503,
        })

        transport.failNext = new EmailError('provider-secret-detail', {
          code: 'provider_rejected',
          providerStatus: 400,
        })
        const rejected = await post(app, validPayload)
        expect(rejected.status).toBe(502)
        const rejectedBody = (await rejected.json()) as {
          error: { code: string; message: string }
        }
        expect(rejectedBody.error).toEqual({
          code: 'provider_rejected',
          message: 'Email provider rejected the request',
        })
        expect(JSON.stringify(rejectedBody)).not.toContain('provider-secret-detail')

        transport.failNext = new EmailError('Resend request timed out', {
          code: 'provider_timeout',
          retryable: true,
        })
        const timedOut = await post(app, validPayload)
        expect(timedOut.status).toBe(504)
        expect(((await timedOut.json()) as { error: { code: string } }).error.code).toBe(
          'provider_timeout',
        )

        transport.failNext = new EmailError('Email request was aborted', {
          code: 'aborted',
        })
        const aborted = await post(app, validPayload)
        expect(aborted.status).toBe(408)
        expect(((await aborted.json()) as { error: { code: string } }).error.code).toBe('aborted')

        transport.failNext = new EmailError('Invalid email input: subject: bad', {
          code: 'invalid_request',
        })
        const invalid = await post(app, validPayload)
        expect(invalid.status).toBe(400)
        const invalidBody = (await invalid.json()) as {
          error: { code: string; message: string }
        }
        expect(invalidBody.error).toEqual({
          code: 'invalid_request',
          message: 'Invalid email request',
        })
      } finally {
        consoleError.mockRestore()
      }
    })
  })

  describe('GET /emails/:id', () => {
    it('returns the record for a known id', async () => {
      const sendRes = await post(app, validPayload)
      const { id } = (await sendRes.json()) as { id: string }

      const res = await app.request(`/emails/${id}`)
      expect(res.status).toBe(200)

      const body = (await res.json()) as Record<string, unknown>
      expect(body.id).toBe(id)
      expect(body.status).toBe('sent')
      expect(body.updatedAt).toEqual(expect.any(String))
    })

    it('returns 404 with an error body for an unknown id', async () => {
      const res = await app.request('/emails/does-not-exist')
      expect(res.status).toBe(404)

      const body = (await res.json()) as { error: { code: string } }
      expect(body.error.code).toBe('not_found')
    })

    it('returns a sanitized 500 when status lookup fails', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        const failing = createEmailApp({
          sendEmail: () => Promise.reject(new Error('not used')),
          getEmailStatus: () => Promise.reject(new Error('store-secret-detail')),
        })
        const res = await failing.request('/emails/some-id')
        expect(res.status).toBe(500)
        const body = (await res.json()) as { error: { code: string; message: string } }
        expect(body.error).toEqual({
          code: 'internal_error',
          message: 'Email status lookup failed',
        })
        expect(JSON.stringify(body)).not.toContain('store-secret-detail')
        expect(consoleError).toHaveBeenCalledWith('Email status request failed', {
          code: 'internal_error',
        })
      } finally {
        consoleError.mockRestore()
      }
    })
  })

  it('can be mounted under an application route prefix', async () => {
    const mounted = new Hono()
    mounted.route('/email', createEmailApp(createEmailServiceFromTransport(transport)))

    const health = await mounted.request('/email/health')
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ ok: true })

    const sent = await mounted.request('/email/emails', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(validPayload),
    })
    expect(sent.status).toBe(202)
    const { id } = (await sent.json()) as { id: string }

    const status = await mounted.request(`/email/emails/${id}`)
    expect(status.status).toBe(200)
  })
})
