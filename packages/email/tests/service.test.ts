import { describe, expect, it, vi } from 'vitest'
import {
  createEmailServiceFromTransport,
  createInMemoryStore,
  EmailError,
  type EmailRecord,
  type EmailStore,
  isEmailError,
} from '../src/index.js'
import { formatAddress } from '../src/provider.js'
import { createFakeTransport, type FakeTransport } from './helpers/fake-transport.js'

const validPayload = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
}

const base64Hello = Buffer.from('hello attachment').toString('base64')

describe('createEmailServiceFromTransport', () => {
  let transport: FakeTransport

  function createService(options?: { store?: EmailStore; now?: () => Date }) {
    return createEmailServiceFromTransport(transport, options)
  }

  it('validates input before calling the transport', async () => {
    transport = createFakeTransport()
    const service = createService()
    const invalidInputs: unknown[] = [
      { subject: 'No sender' },
      { ...validPayload, from: { address: 'not-an-email' } },
      { ...validPayload, to: [] },
      { ...validPayload, to: [{ address: 'bad@' }] },
      { ...validPayload, subject: 'Hello\r\nBcc: injected@example.com' },
      { ...validPayload, subject: 'Hello\u0000' },
      {
        ...validPayload,
        from: { address: 'from@example.com', name: 'X <evil@example.com>' },
      },
      { ...validPayload, from: { address: 'from@example.com', name: '   ' } },
      {
        ...validPayload,
        from: { address: 'from@example.com', name: 'Sender\r\nX-Injected: yes' },
      },
      { ...validPayload, headers: { 'X Bad': 'value' } },
      { ...validPayload, headers: { 'X-Trace': 'ok\r\nBcc: injected@example.com' } },
      { ...validPayload, headers: { Bcc: 'injected@example.com' } },
      { ...validPayload, headers: { 'Content-Type': 'text/html' } },
      {
        ...validPayload,
        attachments: [{ filename: 'a.txt', contentType: 'text/plain', content: 'not base64!' }],
      },
      {
        ...validPayload,
        attachments: [{ filename: '../a.txt', contentType: 'text/plain', content: base64Hello }],
      },
      {
        ...validPayload,
        attachments: [{ filename: 'a\r\nb.txt', contentType: 'text/plain', content: base64Hello }],
      },
      {
        ...validPayload,
        attachments: [
          { filename: 'a.txt', contentType: 'text/plain\r\nX: y', content: base64Hello },
        ],
      },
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
    ]

    for (const invalidInput of invalidInputs) {
      const error = await service.sendEmail(invalidInput as never).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect(isEmailError(error)).toBe(true)
      expect((error as EmailError).code).toBe('invalid_request')
      expect((error as EmailError).issues?.length).toBeGreaterThan(0)
      expect((error as EmailError).message).toContain('Invalid email input:')
    }

    expect(transport.sent).toHaveLength(0)
    expect(transport.sendOptions).toHaveLength(0)
  })

  it('caps custom header count and value length before transport', async () => {
    transport = createFakeTransport()
    const service = createService()
    const headers: Record<string, string> = {}
    for (let i = 0; i < 51; i += 1) headers[`X-H-${i}`] = 'ok'

    const tooMany = await service.sendEmail({ ...validPayload, headers }).catch((e) => e)
    expect(tooMany).toBeInstanceOf(EmailError)
    const tooLong = await service
      .sendEmail({ ...validPayload, headers: { 'X-Long': 'a'.repeat(4097) } })
      .catch((e) => e)
    expect(tooLong).toBeInstanceOf(EmailError)
    expect(transport.sent).toHaveLength(0)
  })

  it('maps every schema field and escaped display names to OutgoingMail', async () => {
    transport = createFakeTransport()
    const service = createService()
    const result = await service.sendEmail({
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

    expect(result.id).toMatch(/^<fake-/)
    expect(result.status).toBe('sent')
    expect(result.createdAt).toEqual(expect.any(String))
    expect(transport.sent).toHaveLength(1)
    const mail = transport.sent[0]
    expect(mail?.from).toBe('"Audrey \\"A\\" \\\\ B" <from@example.com>')
    expect(mail?.to).toEqual(['"Recipient" <to@example.com>'])
    expect(mail?.cc).toEqual(['cc@example.com'])
    expect(mail?.bcc).toEqual(['"Hidden" <bcc@example.com>'])
    expect(mail?.replyTo).toBe('reply@example.com')
    expect(mail?.subject).toBe('Hello')
    expect(mail?.text).toBe('plain body')
    expect(mail?.html).toBe('<p>html body</p>')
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

  it('formats addresses with and without display names', () => {
    expect(formatAddress({ address: 'a@example.com' })).toBe('a@example.com')
    expect(formatAddress({ address: 'a@example.com', name: 'Name' })).toBe('"Name" <a@example.com>')
    expect(formatAddress({ address: 'a@example.com', name: 'A "B" \\ C' })).toBe(
      '"A \\"B\\" \\\\ C" <a@example.com>',
    )
    expect(formatAddress({ address: 'zoe@example.com', name: 'Zoë 李 🚀' })).toBe(
      '"Zoë 李 🚀" <zoe@example.com>',
    )
  })

  it('rejects unsafe or malformed addresses in formatAddress with canonical invalid_request errors', () => {
    const invalidAddresses = [
      { address: 'a@example.com\r\nBcc: evil@example.com' },
      { address: 'a@example.com\r\n' },
      { address: 'a@example.com', name: 'A\r\nBcc: evil@example.com' },
      { address: 'a@example.com', name: 'A\u0000' },
      { address: 'a@example.com', name: 'A\u0007' },
      { address: 'a@example.com', name: 'A\u007f' },
      { address: 'a@example.com', name: 'X <evil@example.com>' },
      { address: 'a@example.com', name: '   ' },
      { address: 'not-an-email' },
      { address: 'a @example.com' },
    ]

    for (const invalid of invalidAddresses) {
      const error = (() => {
        try {
          formatAddress(invalid)
          return undefined
        } catch (caught) {
          return caught
        }
      })()
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('invalid_request')
      expect((error as EmailError).issues?.length).toBeGreaterThan(0)
    }
  })

  it('forwards AbortSignal options to the transport in both supported shapes', async () => {
    transport = createFakeTransport()
    const service = createService()
    const firstController = new AbortController()
    const secondController = new AbortController()

    await service.sendEmail(validPayload, { signal: firstController.signal })
    await service.sendEmail(validPayload, secondController.signal)

    expect(transport.sent).toHaveLength(2)
    expect(transport.sendOptions).toHaveLength(2)
    expect(transport.sendOptions[0]?.signal).toBe(firstController.signal)
    expect(transport.sendOptions[1]?.signal).toBe(secondController.signal)
  })

  it('rejects pre-aborted requests before calling the transport', async () => {
    transport = createFakeTransport()
    const service = createService()
    const controller = new AbortController()
    controller.abort()

    for (const options of [{ signal: controller.signal }, controller.signal]) {
      const error = await service.sendEmail(validPayload, options).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('aborted')
    }

    expect(transport.sent).toHaveLength(0)
    expect(transport.sendOptions).toHaveLength(0)
  })

  it('rejects blank or non-string provider ids as provider_invalid_response without storing', async () => {
    for (const badId of ['', '   ', undefined, null, 42, {}]) {
      transport = createFakeTransport()
      transport.setNextId(badId)
      const service = createService()

      const error = await service.sendEmail(validPayload).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('provider_invalid_response')
      expect((error as EmailError).message).toBe('Email provider returned an invalid message id')
      expect(await service.getEmailStatus('any')).toBeUndefined()
    }
  })

  it('stores the sent record only after provider acceptance with the injected clock', async () => {
    transport = createFakeTransport()
    const fixed = new Date('2026-02-03T04:05:06.000Z')
    const service = createService({ now: () => fixed })

    const result = await service.sendEmail(validPayload)
    expect(result).toEqual({
      id: '<fake-1@plughub.local>',
      status: 'sent',
      createdAt: '2026-02-03T04:05:06.000Z',
    })

    const record = await service.getEmailStatus('<fake-1@plughub.local>')
    expect(record).toEqual({
      id: '<fake-1@plughub.local>',
      status: 'sent',
      createdAt: '2026-02-03T04:05:06.000Z',
      updatedAt: '2026-02-03T04:05:06.000Z',
    })
    expect(await service.getEmailStatus('missing')).toBeUndefined()
  })

  it('does not store a record when the transport rejects', async () => {
    transport = createFakeTransport()
    const providerError = new EmailError('Provider down', {
      code: 'provider_unavailable',
      retryable: true,
    })
    transport.failNext = providerError
    const service = createService()

    const error = await service.sendEmail(validPayload).catch((e: unknown) => e)
    expect(error).toBe(providerError)
    expect(await service.getEmailStatus('<fake-1@plughub.local>')).toBeUndefined()
  })

  it('supports injected stores and creates an independent default store per service', async () => {
    transport = createFakeTransport()
    const saved: EmailRecord[] = []
    const injected: EmailStore = {
      save: (record) => {
        saved.push(record)
      },
      get: (id) => saved.find((record) => record.id === id),
    }

    const withInjected = createService({ store: injected })
    const result = await withInjected.sendEmail(validPayload)
    expect(saved).toHaveLength(1)
    expect(saved[0]?.id).toBe(result.id)
    expect(await withInjected.getEmailStatus(result.id)).toEqual(saved[0])

    const first = createService()
    const second = createService()
    const firstResult = await first.sendEmail(validPayload)
    expect(await first.getEmailStatus(firstResult.id)).toBeDefined()
    expect(await second.getEmailStatus(firstResult.id)).toBeUndefined()
  })

  it('propagates store failures unchanged', async () => {
    transport = createFakeTransport()
    const saveError = new Error('save failed')
    const store: EmailStore = {
      save: vi.fn(() => {
        throw saveError
      }),
      get: vi.fn(() => {
        throw new Error('get failed')
      }),
    }
    const service = createService({ store })

    await expect(service.sendEmail(validPayload)).rejects.toBe(saveError)
    await expect(service.getEmailStatus('id')).rejects.toThrow('get failed')
  })

  it('uses the injected in-memory store for status lookups and copies values', async () => {
    transport = createFakeTransport()
    const store = createInMemoryStore({ maxEntries: 10 })
    const service = createService({ store })
    const result = await service.sendEmail(validPayload)

    const record = await service.getEmailStatus(result.id)
    expect(record?.status).toBe('sent')
    if (record) record.status = 'failed'
    expect((await service.getEmailStatus(result.id))?.status).toBe('sent')
  })

  it('preserves the input object without mutating caller data', async () => {
    transport = createFakeTransport()
    const service = createService()
    const input = {
      ...validPayload,
      to: [{ address: 'to@example.com', name: 'Recipient' }],
      tags: ['one'],
      headers: { 'X-Trace': 'trace' },
      attachments: [
        { filename: 'a.txt', contentType: 'text/plain', content: base64Hello, contentId: 'cid' },
      ],
    }
    const snapshot = structuredClone(input)

    await service.sendEmail(input)
    expect(input).toEqual(snapshot)
  })
})
