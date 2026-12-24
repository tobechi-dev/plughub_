import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AttachmentSchema,
  createEmailService,
  createInMemoryStore,
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  DEFAULT_TIMEOUT_MS,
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
    expect(headers['Idempotency-Key']).toEqual(expect.any(String))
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

    const badTimeout = captureError(() =>
      createEmailService({ apiKey: 're_test_key', timeoutMs: 0 }),
    )
    expect(badTimeout.message).toContain('RESEND_TIMEOUT_MS')

    const tooLargeTimeout = captureError(() =>
      createEmailService({ apiKey: 're_test_key', timeoutMs: 300_001 }),
    )
    expect(tooLargeTimeout.message).toContain('RESEND_TIMEOUT_MS')

    const badRetries = captureError(() =>
      createEmailService({ apiKey: 're_test_key', maxRetries: 99 }),
    )
    expect(badRetries.message).toContain('RESEND_MAX_RETRIES')

    const badDelay = captureError(() =>
      createEmailService({ apiKey: 're_test_key', retryBaseDelayMs: -1 }),
    )
    expect(badDelay.message).toContain('RESEND_RETRY_BASE_DELAY_MS')

    expect(isEmailError(empty)).toBe(true)
  })

  it('loadConfig trims keys and reports env variable names', () => {
    expect(loadConfig({ RESEND_API_KEY: '  re_env_key  ' })).toEqual({
      apiKey: 're_env_key',
    })
    expect(
      loadConfig({
        RESEND_API_KEY: 're_env_key',
        RESEND_TIMEOUT_MS: '5000',
        RESEND_MAX_RETRIES: '1',
        RESEND_RETRY_BASE_DELAY_MS: '50',
      }),
    ).toEqual({
      apiKey: 're_env_key',
      timeoutMs: 5000,
      maxRetries: 1,
      retryBaseDelayMs: 50,
    })

    const missing = captureError(() => loadConfig({}))
    expect(missing.code).toBe('configuration_error')
    expect(missing.message).toContain('RESEND_API_KEY')

    const blank = captureError(() => loadConfig({ RESEND_API_KEY: '   ' }))
    expect(blank.message).toContain('RESEND_API_KEY')

    const withSpace = captureError(() => loadConfig({ RESEND_API_KEY: 're_env key' }))
    expect(withSpace.message).toContain('RESEND_API_KEY')

    const badTimeout = captureError(() =>
      loadConfig({ RESEND_API_KEY: 're_env_key', RESEND_TIMEOUT_MS: 'not-a-number' }),
    )
    expect(badTimeout.message).toContain('RESEND_TIMEOUT_MS')

    const badRetries = captureError(() =>
      loadConfig({ RESEND_API_KEY: 're_env_key', RESEND_MAX_RETRIES: '-1' }),
    )
    expect(badRetries.message).toContain('RESEND_MAX_RETRIES')

    const badDelay = captureError(() =>
      loadConfig({ RESEND_API_KEY: 're_env_key', RESEND_RETRY_BASE_DELAY_MS: '70000' }),
    )
    expect(badDelay.message).toContain('RESEND_RETRY_BASE_DELAY_MS')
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
    expect((rejected as EmailError).retryable).toBe(false)
    expect((rejected as EmailError).providerStatus).toBe(400)
    expect((rejected as EmailError).message).not.toContain('provider-secret-detail')
    expect(rejectedCalls).toHaveLength(1)

    vi.unstubAllGlobals()
    const unavailableCalls = stubFetch(() => new Response('upstream-secret-body', { status: 503 }))
    const unavailable = await createEmailService({ apiKey: 're_test_key', maxRetries: 0 })
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(unavailable).toBeInstanceOf(EmailError)
    expect((unavailable as EmailError).code).toBe('provider_unavailable')
    expect((unavailable as EmailError).retryable).toBe(true)
    expect((unavailable as EmailError).providerStatus).toBe(503)
    expect(unavailableCalls).toHaveLength(1)

    vi.unstubAllGlobals()
    stubFetch(() => {
      throw new TypeError('fetch failed')
    })
    const network = await createEmailService({ apiKey: 're_test_key', maxRetries: 0 })
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(network).toBeInstanceOf(EmailError)
    expect((network as EmailError).code).toBe('provider_unavailable')
    expect((network as EmailError).retryable).toBe(true)
  })

  it('retries transient 5xx responses with the same idempotency key and bounded attempts', async () => {
    const calls = stubFetch((_call, index) => {
      if (index === 0) {
        return new Response('upstream-secret-body', { status: 500 })
      }
      return jsonResponse({ id: 'after-retry' })
    })
    const email = createEmailService({
      apiKey: 're_test_key',
      maxRetries: 1,
      retryBaseDelayMs: 0,
      timeoutMs: 1000,
    })

    const result = await email.sendEmail(validInput)
    expect(result.id).toBe('after-retry')
    expect(calls).toHaveLength(2)
    const first = calls[0]
    const second = calls[1]
    if (!first || !second) throw new Error('Expected two fetch calls')
    const headers0 = first.init.headers as Record<string, string>
    const headers1 = second.init.headers as Record<string, string>
    expect(headers0['Idempotency-Key']).toBe(headers1['Idempotency-Key'])
    expect(headers0['Idempotency-Key']).toBeTruthy()
  })

  it('classifies 408, 429, and 5xx responses as retryable and exposes Retry-After', async () => {
    const calls408 = stubFetch(() => new Response('request timeout', { status: 408 }))
    const error408 = await createEmailService({ apiKey: 're_test_key', maxRetries: 0 })
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(error408).toBeInstanceOf(EmailError)
    expect((error408 as EmailError).code).toBe('provider_unavailable')
    expect((error408 as EmailError).retryable).toBe(true)
    expect((error408 as EmailError).providerStatus).toBe(408)
    expect(calls408).toHaveLength(1)

    vi.unstubAllGlobals()
    stubFetch(
      () =>
        new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '2' },
        }),
    )
    const error429 = await createEmailService({ apiKey: 're_test_key', maxRetries: 0 })
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(error429).toBeInstanceOf(EmailError)
    expect((error429 as EmailError).code).toBe('provider_unavailable')
    expect((error429 as EmailError).retryable).toBe(true)
    expect((error429 as EmailError).providerStatus).toBe(429)
    expect((error429 as EmailError).retryAfterMs).toBe(2000)

    vi.unstubAllGlobals()
    stubFetch(() => new Response('unavailable', { status: 502 }))
    const error502 = await createEmailService({ apiKey: 're_test_key', maxRetries: 0 })
      .sendEmail(validInput)
      .catch((e: unknown) => e)
    expect(error502).toBeInstanceOf(EmailError)
    expect((error502 as EmailError).code).toBe('provider_unavailable')
    expect((error502 as EmailError).retryable).toBe(true)
    expect((error502 as EmailError).providerStatus).toBe(502)
  })

  it('honors Retry-After on 429 and stops at maxRetries', async () => {
    const calls = stubFetch((_call, index) => {
      if (index === 0) {
        return new Response('busy', { status: 429, headers: { 'Retry-After': '0' } })
      }
      return jsonResponse({ id: 'after-429' })
    })
    const email = createEmailService({
      apiKey: 're_test_key',
      maxRetries: 1,
      retryBaseDelayMs: 0,
    })
    await expect(email.sendEmail(validInput)).resolves.toMatchObject({ id: 'after-429' })
    expect(calls).toHaveLength(2)
  })

  it('exhausts bounded retries on 5xx', async () => {
    const calls = stubFetch(() => new Response('unavailable', { status: 503 }))
    const email = createEmailService({
      apiKey: 're_test_key',
      maxRetries: 1,
      retryBaseDelayMs: 0,
    })

    const error = await email.sendEmail(validInput).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_unavailable')
    expect((error as EmailError).retryable).toBe(true)
    expect((error as EmailError).providerStatus).toBe(503)
    expect(calls).toHaveLength(2)
  })

  it('does not retry non-retryable 4xx responses', async () => {
    const calls = stubFetch(() => new Response('provider-secret-detail', { status: 400 }))
    const email = createEmailService({
      apiKey: 're_test_key',
      maxRetries: 3,
      retryBaseDelayMs: 0,
    })

    const error = await email.sendEmail(validInput).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_rejected')
    expect((error as EmailError).retryable).toBe(false)
    expect((error as EmailError).providerStatus).toBe(400)
    expect((error as EmailError).message).not.toContain('provider-secret-detail')
    expect(calls).toHaveLength(1)
  })

  it('retries network failures', async () => {
    const calls = stubFetch((_call, index) => {
      if (index === 0) throw new TypeError('fetch failed')
      return jsonResponse({ id: 'after-network-error' })
    })
    const email = createEmailService({
      apiKey: 're_test_key',
      maxRetries: 1,
      retryBaseDelayMs: 0,
    })
    await expect(email.sendEmail(validInput)).resolves.toMatchObject({
      id: 'after-network-error',
    })
    expect(calls).toHaveLength(2)
  })

  it('fails a never-resolving fetch within the configured timeout', async () => {
    stubFetch(() => new Promise<Response>(() => {}))
    const email = createEmailService({
      apiKey: 're_test_key',
      timeoutMs: 25,
      maxRetries: 0,
    })
    const started = Date.now()
    const error = await email.sendEmail(validInput).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_timeout')
    expect((error as EmailError).retryable).toBe(true)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('supports AbortSignal and rejects pre-aborted requests', async () => {
    const calls = stubFetch(() => new Promise<Response>(() => {}))
    const email = createEmailService(validConfig)

    const preAborted = new AbortController()
    preAborted.abort()
    const pre = await email.sendEmail(validInput, preAborted.signal).catch((e: unknown) => e)
    expect(pre).toBeInstanceOf(EmailError)
    expect((pre as EmailError).code).toBe('aborted')
    expect(calls).toHaveLength(0)

    const controller = new AbortController()
    const pending = email.sendEmail(validInput, { signal: controller.signal })
    setTimeout(() => controller.abort(), 10)
    const aborted = await pending.catch((e: unknown) => e)
    expect(aborted).toBeInstanceOf(EmailError)
    expect((aborted as EmailError).code).toBe('aborted')
    expect(calls).toHaveLength(1)
  })

  it('keeps default status records isolated to each service instance', async () => {
    const calls = stubFetch((_call, index) => jsonResponse({ id: `msg-isolated-${index}` }))
    const first = createEmailService(validConfig)
    const second = createEmailService(validConfig)

    const result = await first.sendEmail(validInput)

    expect(await first.getEmailStatus(result.id)).toMatchObject({ id: result.id, status: 'sent' })
    expect(await second.getEmailStatus(result.id)).toBeUndefined()
    expect(calls).toHaveLength(1)
  })

  it('shares records across service instances that inject the same store', async () => {
    const calls = stubFetch((_call, index) => jsonResponse({ id: `msg-shared-${index}` }))
    const store = createInMemoryStore()
    const first = createEmailService(validConfig, { store })
    const second = createEmailService(validConfig, { store })

    const result = await first.sendEmail(validInput)

    expect(await second.getEmailStatus(result.id)).toMatchObject({
      id: result.id,
      status: 'sent',
    })
    expect(store.size()).toBe(1)
    expect(calls).toHaveLength(1)
  })

  it('accepts an injectable bounded/TTL store and injectable clock', async () => {
    stubFetch((_call, index) => jsonResponse({ id: `msg-${index + 1}` }))
    let storeNow = 10_000
    let serviceNow = new Date('2026-01-01T00:00:00.000Z')
    const store = createInMemoryStore({
      maxEntries: 1,
      ttlMs: 1000,
      now: () => storeNow,
    })
    const email = createEmailService(validConfig, {
      store,
      now: () => serviceNow,
    })

    const first = await email.sendEmail(validInput)
    serviceNow = new Date('2026-01-01T00:00:01.000Z')
    const second = await email.sendEmail(validInput)
    expect(first.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(second.createdAt).toBe('2026-01-01T00:00:01.000Z')
    expect(store.size()).toBe(1)
    expect(await email.getEmailStatus(first.id)).toBeUndefined()
    expect((await email.getEmailStatus(second.id))?.id).toBe(second.id)

    storeNow += 2000
    expect(await email.getEmailStatus(second.id)).toBeUndefined()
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
    expect(ResendConfigSchema.safeParse({ apiKey: 're_test_key', timeoutMs: 0 }).success).toBe(
      false,
    )
    expect(
      ResendConfigSchema.safeParse({ apiKey: 're_test_key', timeoutMs: 300_001 }).success,
    ).toBe(false)
    expect(ResendConfigSchema.safeParse({ apiKey: 're_test_key', maxRetries: 6 }).success).toBe(
      false,
    )
    expect(
      ResendConfigSchema.safeParse({ apiKey: 're_test_key', retryBaseDelayMs: -1 }).success,
    ).toBe(false)
    expect(DEFAULT_TIMEOUT_MS).toBe(10_000)
    expect(DEFAULT_MAX_RETRIES).toBe(2)
    expect(DEFAULT_RETRY_BASE_DELAY_MS).toBe(200)
    expect(DEFAULT_STORE_MAX_ENTRIES).toBe(1000)
    expect(DEFAULT_STORE_TTL_MS).toBe(24 * 60 * 60 * 1000)
    expect(typeof EmailError).toBe('function')
  })
})
