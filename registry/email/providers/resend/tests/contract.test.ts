import { beforeEach, describe, expect, it } from 'vitest'
import { createAdapter } from '../src/adapter.js'
import { createServer } from '../src/server.js'
import { createInMemoryStore } from '../src/store.js'
import { createFakeTransport, type FakeTransport } from './helpers/fake-transport.js'

const validPayload = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
}

const base64Hello = Buffer.from('hello attachment').toString('base64')

function post(app: ReturnType<typeof createServer>, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request('/emails', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )
}

describe('email capability contract', () => {
  let app: ReturnType<typeof createServer>
  let transport: FakeTransport

  beforeEach(() => {
    transport = createFakeTransport()
    const adapter = createAdapter(transport, createInMemoryStore())
    app = createServer(adapter)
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
      const body = (await res.json()) as { error: { code: string } }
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
      const body = (await res.json()) as { error: { code: string } }
      expect(body.error.code).toBe('invalid_json')
    })

    it('returns 500 with a provider_error when the transport fails', async () => {
      transport.failNext = new Error('SMTP connection refused')

      const res = await post(app, validPayload)

      expect(res.status).toBe(500)
      const body = (await res.json()) as { error: { code: string; message: string } }
      expect(body.error.code).toBe('provider_error')
      expect(body.error.message).toBe('SMTP connection refused')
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
  })
})
