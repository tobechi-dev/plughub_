import { afterEach, describe, expect, it, vi } from 'vitest'
import { createResendTransport } from '../src/transports/resend.js'

const mail = {
  from: '"Sender" <from@example.com>',
  to: ['to@example.com'],
  cc: ['cc@example.com'],
  bcc: ['bcc@example.com'],
  replyTo: 'reply@example.com',
  subject: 'Hello',
  text: 'Hello world',
  html: '<p>Hello world</p>',
  headers: { 'X-Trace': 'trace-1' },
  attachments: [
    {
      filename: 'note.txt',
      contentType: 'text/plain',
      content: Buffer.from('hello attachment').toString('base64'),
      cid: 'cid-1',
    },
  ],
}

describe('Resend wire-level payload', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts the mapped payload with bearer authentication', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'email-1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const transport = createResendTransport({ apiKey: 're_test_placeholder' })
    const result = await transport.send(mail)

    expect(result).toEqual({ id: 'email-1' })
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer re_test_placeholder',
      'Content-Type': 'application/json',
    })
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: mail.from,
      to: mail.to,
      cc: mail.cc,
      bcc: mail.bcc,
      reply_to: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: mail.headers,
      attachments: [
        {
          filename: 'note.txt',
          content: mail.attachments[0]?.content,
        },
      ],
    })
  })
})
