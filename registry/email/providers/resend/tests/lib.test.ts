import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AttachmentSchema,
  createEmailService,
  EmailAddressSchema,
  EmailError,
  EmailRecordSchema,
  isEmailError,
  loadConfig,
  ResendConfigSchema,
  SendEmailInputSchema,
  SendEmailResultSchema,
} from '../src/index.js'

const validConfig = { apiKey: 're_test_key' }

const validInput = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
}

interface FetchCall {
  url: string
  init: RequestInit
  body: Record<string, unknown>
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

function stubFetch(
  handler: (call: FetchCall, index: number) => Promise<Response> | Response,
): FetchCall[] {
  const calls: FetchCall[] = []
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const requestInit = init ?? {}
    let body: Record<string, unknown> = {}
    if (typeof requestInit.body === 'string') {
      try {
        body = JSON.parse(requestInit.body) as Record<string, unknown>
      } catch {
        body = {}
      }
    }
    const call = { url: String(input), init: requestInit, body }
    calls.push(call)
    return handler(call, calls.length - 1)
  })
  vi.stubGlobal('fetch', mock)
  return calls
}

function captureError(fn: () => unknown): EmailError {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(EmailError)
    return error as EmailError
  }
  throw new Error('Expected function to throw')
}

describe('createEmailService (Resend)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends an email, maps every schema field, and stores its status', async () => {
    const calls = stubFetch(() => jsonResponse({ id: 'resend-id-1' }))
    const email = createEmailService({ apiKey: ' re_test_key ' })
    const base64 = Buffer.from('attachment bytes').toString('base64')

    const result = await email.sendEmail({
      from: { address: 'from@example.com', name: 'Sender' },
      to: [{ address: 'to@example.com', name: 'Recipient' }],
      cc: [{ address: 'cc@example.com' }],
      bcc: [{ address: 'bcc@example.com' }],
      replyTo: { address: 'reply@example.com' },
      subject: 'Hello',
      text: 'Hello world',
      html: '<p>Hello world</p>',
      headers: { 'X-Trace': 'trace-1' },
      tags: ['welcome', 'transactional'],
      attachments: [
        {
          filename: 'note.txt',
          contentType: 'text/plain',
          content: base64,
          contentId: 'cid-1',
        },
      ],
    })

    expect(result.id).toBe('resend-id-1')
    expect(result.status).toBe('sent')
    expect(result.createdAt).toEqual(expect.any(String))

    expect(calls).toHaveLength(1)
    const call = calls[0]
    if (!call) throw new Error('Expected a fetch call')
    expect(call.url).toBe('https://api.resend.com/emails')
    const headers = call.init.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer re_test_key')
    expect(call.body).toEqual({
      from: '"Sender" <from@example.com>',
      to: ['"Recipient" <to@example.com>'],
      cc: ['cc@example.com'],
      bcc: ['bcc@example.com'],
      reply_to: 'reply@example.com',
      subject: 'Hello',
      text: 'Hello world',
      html: '<p>Hello world</p>',
      headers: { 'X-Trace': 'trace-1' },
      tags: [
        { name: 'tag', value: 'welcome' },
        { name: 'tag', value: 'transactional' },
      ],
      attachments: [
        {
          filename: 'note.txt',
          content: base64,
          content_type: 'text/plain',
          content_id: 'cid-1',
        },
      ],
    })

    const record = await email.getEmailStatus(result.id)
    expect(record?.id).toBe('resend-id-1')
    expect(record?.status).toBe('sent')
    expect(await email.getEmailStatus('unknown-id')).toBeUndefined()
  })

  it('validates direct configuration at construction with env variable names', () => {
    const blank = captureError(() => createEmailService({ apiKey: '   ' }))
    expect(blank.code).toBe('configuration_error')
    expect(blank.message).toContain('RESEND_API_KEY')

    const empty = captureError(() => createEmailService({ apiKey: '' }))
    expect(empty.code).toBe('configuration_error')
    expect(empty.message).toContain('RESEND_API_KEY')

    const spaces = captureError(() => createEmailService({ apiKey: 're_ has space' }))
    expect(spaces.message).toContain('RESEND_API_KEY')

    const missing = captureError(() => createEmailService({} as unknown as { apiKey: string }))
    expect(missing.message).toContain('RESEND_API_KEY')

    expect(isEmailError(empty)).toBe(true)
  })

  it('loadConfig trims keys and reports env variable names', () => {
    expect(loadConfig({ RESEND_API_KEY: '  re_env_key  ' })).toEqual({
      apiKey: 're_env_key',
    })

    const missing = captureError(() => loadConfig({}))
    expect(missing.code).toBe('configuration_error')
    expect(missing.message).toContain('RESEND_API_KEY')

    const blank = captureError(() => loadConfig({ RESEND_API_KEY: '   ' }))
    expect(blank.message).toContain('RESEND_API_KEY')

    const withSpace = captureError(() => loadConfig({ RESEND_API_KEY: 're_env key' }))
    expect(withSpace.message).toContain('RESEND_API_KEY')
  })

  it('rejects invalid input before calling fetch', async () => {
    const calls = stubFetch(() => jsonResponse({ id: 'should-not-send' }))
    const email = createEmailService(validConfig)

    const badInputs = [
      { ...validInput, subject: 'Hello\r\nBcc: injected@example.com' },
      { ...validInput, headers: { 'X Bad': 'value' } },
      { ...validInput, to: [] },
      { ...validInput, from: { address: 'not-an-email' } },
      { ...validInput, subject: '' },
      {
        ...validInput,
        attachments: [{ filename: 'a.txt', contentType: 'text/plain', content: 'not base64!' }],
      },
    ]

    for (const badInput of badInputs) {
      const error = await email.sendEmail(badInput).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      const emailError = error as EmailError
      expect(emailError.code).toBe('invalid_request')
      expect(emailError.issues?.length).toBeGreaterThan(0)
    }

    expect(calls).toHaveLength(0)
  })

  it('validates provider success responses and wraps malformed JSON', async () => {
    for (const handler of [
      () => jsonResponse({}),
      () => jsonResponse({ id: 123 }),
      () => jsonResponse({ id: '   ' }),
      () => new Response('{not json', { status: 200 }),
      () => new Response('null', { status: 200 }),
    ]) {
      const calls = stubFetch(handler)
      const email = createEmailService(validConfig)
      const error = await email.sendEmail(validInput).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('provider_invalid_response')
      expect(calls).toHaveLength(1)
      vi.unstubAllGlobals()
    }
  })

  it('types provider HTTP and network errors without echoing upstream bodies', async () => {
    const rejectedCalls = stubFetch(() => new Response('provider-secret-detail', { status: 400 }))
    const rejected = await createEmailService(validConfig)
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(rejected).toBeInstanceOf(EmailError)
    expect((rejected as EmailError).code).toBe('provider_rejected')
    expect((rejected as EmailError).providerStatus).toBe(400)
    expect((rejected as EmailError).message).not.toContain('provider-secret-detail')
    expect(rejectedCalls).toHaveLength(1)

    vi.unstubAllGlobals()
    const unavailableCalls = stubFetch(() => new Response('upstream-secret-body', { status: 503 }))
    const unavailable = await createEmailService(validConfig)
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(unavailable).toBeInstanceOf(EmailError)
    expect((unavailable as EmailError).code).toBe('provider_unavailable')
    expect((unavailable as EmailError).providerStatus).toBe(503)
    expect(unavailableCalls).toHaveLength(1)

    vi.unstubAllGlobals()
    stubFetch(() => {
      throw new TypeError('fetch failed')
    })
    const network = await createEmailService(validConfig)
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(network).toBeInstanceOf(EmailError)
    expect((network as EmailError).code).toBe('provider_unavailable')
  })

  it('exports validation schemas and error types from the package entry point', () => {
    expect(SendEmailInputSchema.safeParse(validInput).success).toBe(true)
    expect(SendEmailInputSchema.safeParse({ ...validInput, subject: '\r\n' }).success).toBe(false)
    expect(EmailAddressSchema.safeParse({ address: 'not-an-email' }).success).toBe(false)
    expect(AttachmentSchema).toBeDefined()
    expect(EmailRecordSchema).toBeDefined()
    expect(SendEmailResultSchema).toBeDefined()
    expect(ResendConfigSchema.safeParse({ apiKey: 're_test_key' }).success).toBe(true)
    expect(ResendConfigSchema.safeParse({ apiKey: '' }).success).toBe(false)
    expect(typeof EmailError).toBe('function')
  })
})
