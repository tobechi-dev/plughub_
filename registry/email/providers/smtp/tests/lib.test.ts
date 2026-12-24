import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AttachmentSchema,
  createEmailService,
  createInMemoryStore,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_SMTP_MAX_RETRIES,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  DEFAULT_TIMEOUT_MS,
  EmailAddressSchema,
  EmailError,
  EmailRecordSchema,
  isEmailError,
  loadConfig,
  SendEmailInputSchema,
  SendEmailResultSchema,
  SmtpConfigSchema,
} from '../src/index.js'

const captured = vi.hoisted(() => ({
  calls: [] as Array<{ mail: unknown; options: unknown }>,
  nextError: null as unknown,
  nextId: null as string | null,
  counter: 0,
}))

vi.mock('../src/transports/nodemailer.js', () => ({
  createNodemailerTransport: () => ({
    async send(mail: unknown, options?: unknown) {
      captured.calls.push({ mail, options })
      if (captured.nextError) {
        const error = captured.nextError
        captured.nextError = null
        throw error
      }
      captured.counter += 1
      return { id: captured.nextId ?? `<fake-${captured.counter}@plughub.local>` }
    },
  }),
}))

const validConfig = {
  host: 'localhost',
  port: 1025,
  user: 'dev',
  password: 'dev',
  secure: false,
}

const validEnv = {
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_USER: 'dev',
  SMTP_PASSWORD: 'dev',
  SMTP_SECURE: 'false',
}

const validInput = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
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

describe('createEmailService (SMTP)', () => {
  beforeEach(() => {
    captured.calls.length = 0
    captured.nextError = null
    captured.nextId = null
    captured.counter = 0
  })

  it('sends an email through the public factory and stores its status', async () => {
    const email = createEmailService(validConfig)
    const result = await email.sendEmail(validInput)

    expect(result.id).toEqual(expect.any(String))
    expect(result.status).toBe('sent')
    expect(result.createdAt).toEqual(expect.any(String))

    const record = await email.getEmailStatus(result.id)
    expect(record?.id).toBe(result.id)
    expect(record?.status).toBe('sent')
    expect(await email.getEmailStatus('does-not-exist')).toBeUndefined()
  })

  it('forwards AbortSignal and rejects pre-aborted requests before transport', async () => {
    const email = createEmailService(validConfig)
    const controller = new AbortController()

    await email.sendEmail(validInput, { signal: controller.signal })
    expect(captured.calls).toHaveLength(1)
    const call = captured.calls[0]
    if (!call) throw new Error('Expected a transport call')
    expect(call.mail).toMatchObject({
      from: '"Sender" <from@example.com>',
      to: ['to@example.com'],
      subject: 'Hello',
      text: 'Hello world',
    })
    expect((call.options as { signal?: AbortSignal }).signal).toBe(controller.signal)

    const preAborted = new AbortController()
    preAborted.abort()
    const error = await email.sendEmail(validInput, preAborted.signal).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect(captured.calls).toHaveLength(1)
  })

  it('validates direct configuration at construction with env variable names', () => {
    const empty = captureError(() =>
      createEmailService({ host: '', port: 0, user: '', password: '', secure: false }),
    )
    expect(empty.code).toBe('configuration_error')
    expect(empty.message).toContain('SMTP_HOST')
    expect(empty.message).toContain('SMTP_PORT')
    expect(empty.message).toContain('SMTP_USER')
    expect(empty.message).toContain('SMTP_PASSWORD')

    const blankPassword = captureError(() =>
      createEmailService({ ...validConfig, password: '   ' }),
    )
    expect(blankPassword.message).toContain('SMTP_PASSWORD')

    const badPort = captureError(() => createEmailService({ ...validConfig, port: 70000 }))
    expect(badPort.message).toContain('SMTP_PORT')

    const zeroPort = captureError(() => createEmailService({ ...validConfig, port: 0 }))
    expect(zeroPort.message).toContain('SMTP_PORT')

    const blankHost = captureError(() => createEmailService({ ...validConfig, host: '   ' }))
    expect(blankHost.message).toContain('SMTP_HOST')

    const hostSpaces = captureError(() => createEmailService({ ...validConfig, host: 'bad host' }))
    expect(hostSpaces.message).toContain('SMTP_HOST')

    const badSecure = captureError(() =>
      createEmailService({
        ...validConfig,
        secure: 'maybe' as unknown as boolean,
      }),
    )
    expect(badSecure.message).toContain('SMTP_SECURE')

    const badRequireTls = captureError(() =>
      createEmailService({
        ...validConfig,
        requireTLS: 'sometimes' as unknown as boolean,
      }),
    )
    expect(badRequireTls.message).toContain('SMTP_REQUIRE_TLS')

    const badTimeout = captureError(() => createEmailService({ ...validConfig, timeoutMs: 0 }))
    expect(badTimeout.message).toContain('SMTP_TIMEOUT_MS')

    const tooLargeTimeout = captureError(() =>
      createEmailService({ ...validConfig, timeoutMs: 300_001 }),
    )
    expect(tooLargeTimeout.message).toContain('SMTP_TIMEOUT_MS')

    const badRetries = captureError(() => createEmailService({ ...validConfig, maxRetries: 6 }))
    expect(badRetries.message).toContain('SMTP_MAX_RETRIES')

    const badDelay = captureError(() =>
      createEmailService({ ...validConfig, retryBaseDelayMs: -1 }),
    )
    expect(badDelay.message).toContain('SMTP_RETRY_BASE_DELAY_MS')
    expect(captured.calls).toHaveLength(0)
  })

  it('parses SMTP booleans strictly and validates env bounds with SMTP_* labels', () => {
    expect(loadConfig({ ...validEnv, SMTP_SECURE: 'TRUE' }).secure).toBe(true)
    expect(loadConfig({ ...validEnv, SMTP_SECURE: 'yes' }).secure).toBe(true)
    expect(loadConfig({ ...validEnv, SMTP_SECURE: '1' }).secure).toBe(true)
    expect(loadConfig({ ...validEnv, SMTP_SECURE: 'off' }).secure).toBe(false)
    expect(loadConfig({ ...validEnv, SMTP_SECURE: 'FALSE' }).secure).toBe(false)
    expect(loadConfig({ ...validEnv, SMTP_REQUIRE_TLS: '1' }).requireTLS).toBe(true)
    expect(loadConfig({ ...validEnv, SMTP_REQUIRE_TLS: 'no' }).requireTLS).toBe(false)
    expect(loadConfig({ ...validEnv, SMTP_PORT: ' 2525 ' }).port).toBe(2525)
    expect(
      loadConfig({
        SMTP_HOST: 'localhost',
        SMTP_USER: 'dev',
        SMTP_PASSWORD: 'dev',
      }),
    ).toMatchObject({ port: 587, secure: false })
    expect(
      loadConfig({
        ...validEnv,
        SMTP_TIMEOUT_MS: '2500',
        SMTP_MAX_RETRIES: '2',
        SMTP_RETRY_BASE_DELAY_MS: '25',
      }),
    ).toMatchObject({ timeoutMs: 2500, maxRetries: 2, retryBaseDelayMs: 25 })

    const missing = captureError(() => loadConfig({}))
    expect(missing.message).toContain('SMTP_HOST')
    expect(missing.message).toContain('SMTP_USER')
    expect(missing.message).toContain('SMTP_PASSWORD')

    const badBoolean = captureError(() => loadConfig({ ...validEnv, SMTP_SECURE: 'maybe' }))
    expect(badBoolean.message).toContain('SMTP_SECURE')

    const badRequireTls = captureError(() =>
      loadConfig({ ...validEnv, SMTP_REQUIRE_TLS: 'sometimes' }),
    )
    expect(badRequireTls.message).toContain('SMTP_REQUIRE_TLS')

    const badPort = captureError(() => loadConfig({ ...validEnv, SMTP_PORT: '70000' }))
    expect(badPort.message).toContain('SMTP_PORT')

    const zeroPort = captureError(() => loadConfig({ ...validEnv, SMTP_PORT: '0' }))
    expect(zeroPort.message).toContain('SMTP_PORT')

    const nonNumericPort = captureError(() => loadConfig({ ...validEnv, SMTP_PORT: 'not-a-port' }))
    expect(nonNumericPort.message).toContain('SMTP_PORT')

    const blankHost = captureError(() => loadConfig({ ...validEnv, SMTP_HOST: '   ' }))
    expect(blankHost.message).toContain('SMTP_HOST')

    const hostSpaces = captureError(() => loadConfig({ ...validEnv, SMTP_HOST: 'bad host' }))
    expect(hostSpaces.message).toContain('SMTP_HOST')

    const blankUser = captureError(() => loadConfig({ ...validEnv, SMTP_USER: '   ' }))
    expect(blankUser.message).toContain('SMTP_USER')

    const blankPassword = captureError(() => loadConfig({ ...validEnv, SMTP_PASSWORD: '   ' }))
    expect(blankPassword.message).toContain('SMTP_PASSWORD')

    const badTimeout = captureError(() => loadConfig({ ...validEnv, SMTP_TIMEOUT_MS: '0' }))
    expect(badTimeout.message).toContain('SMTP_TIMEOUT_MS')

    const badRetries = captureError(() => loadConfig({ ...validEnv, SMTP_MAX_RETRIES: '6' }))
    expect(badRetries.message).toContain('SMTP_MAX_RETRIES')

    const badDelay = captureError(() => loadConfig({ ...validEnv, SMTP_RETRY_BASE_DELAY_MS: '-1' }))
    expect(badDelay.message).toContain('SMTP_RETRY_BASE_DELAY_MS')
  })

  it('rejects invalid input before calling the transport', async () => {
    const email = createEmailService(validConfig)

    const badInputs = [
      { ...validInput, subject: 'Hello\r\nBcc: injected@example.com' },
      { ...validInput, subject: '' },
      { ...validInput, to: [] },
      { ...validInput, from: { address: 'not-an-email' } },
      { ...validInput, headers: { 'X Bad': 'value' } },
      {
        ...validInput,
        attachments: [{ filename: '../a.txt', contentType: 'text/plain', content: 'aGVsbG8=' }],
      },
    ]

    for (const badInput of badInputs) {
      const error = await email.sendEmail(badInput).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(EmailError)
      expect((error as EmailError).code).toBe('invalid_request')
      expect((error as EmailError).issues?.length).toBeGreaterThan(0)
    }

    expect(captured.calls).toHaveLength(0)
  })

  it('validates transport responses and preserves typed transport errors', async () => {
    const email = createEmailService(validConfig)
    captured.nextId = '   '
    const invalidId = await email.sendEmail(validInput).catch((e: unknown) => e)
    expect(invalidId).toBeInstanceOf(EmailError)
    expect((invalidId as EmailError).code).toBe('provider_invalid_response')

    captured.nextError = new EmailError('SMTP authentication failed', {
      code: 'provider_rejected',
      providerStatus: 535,
    })
    const rejected = await email.sendEmail(validInput).catch((e: unknown) => e)
    expect(rejected).toBeInstanceOf(EmailError)
    expect((rejected as EmailError).code).toBe('provider_rejected')
    expect((rejected as EmailError).providerStatus).toBe(535)
    expect(isEmailError(rejected)).toBe(true)
  })

  it('keeps default status records isolated to each service instance', async () => {
    const first = createEmailService(validConfig)
    const second = createEmailService(validConfig)

    const result = await first.sendEmail(validInput)

    expect(await first.getEmailStatus(result.id)).toMatchObject({ id: result.id, status: 'sent' })
    expect(await second.getEmailStatus(result.id)).toBeUndefined()
  })

  it('shares records across service instances that inject the same store', async () => {
    const store = createInMemoryStore()
    const first = createEmailService(validConfig, { store })
    const second = createEmailService(validConfig, { store })

    const result = await first.sendEmail(validInput)

    expect(await second.getEmailStatus(result.id)).toMatchObject({
      id: result.id,
      status: 'sent',
    })
    expect(store.size()).toBe(1)
  })

  it('accepts an injectable bounded/TTL store and injectable clock', async () => {
    let storeNow = 10_000
    let serviceNow = new Date('2026-01-01T00:00:00.000Z')
    const store = createInMemoryStore({ maxEntries: 1, ttlMs: 1000, now: () => storeNow })
    const email = createEmailService(validConfig, { store, now: () => serviceNow })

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
    expect(SendEmailInputSchema.safeParse({ ...validInput, to: [] }).success).toBe(false)
    expect(EmailAddressSchema.safeParse({ address: 'bad@' }).success).toBe(false)
    expect(SmtpConfigSchema.safeParse(validConfig).success).toBe(true)
    expect(SmtpConfigSchema.safeParse({ ...validConfig, port: 0 }).success).toBe(false)
    expect(SmtpConfigSchema.safeParse({ ...validConfig, timeoutMs: 0 }).success).toBe(false)
    expect(SmtpConfigSchema.safeParse({ ...validConfig, timeoutMs: 300_001 }).success).toBe(false)
    expect(SmtpConfigSchema.safeParse({ ...validConfig, maxRetries: 6 }).success).toBe(false)
    expect(SmtpConfigSchema.safeParse({ ...validConfig, retryBaseDelayMs: -1 }).success).toBe(false)
    expect(DEFAULT_TIMEOUT_MS).toBe(10_000)
    expect(DEFAULT_SMTP_MAX_RETRIES).toBe(0)
    expect(DEFAULT_RETRY_BASE_DELAY_MS).toBe(200)
    expect(DEFAULT_STORE_MAX_ENTRIES).toBe(1000)
    expect(DEFAULT_STORE_TTL_MS).toBe(24 * 60 * 60 * 1000)
    expect(AttachmentSchema).toBeDefined()
    expect(EmailRecordSchema).toBeDefined()
    expect(SendEmailResultSchema).toBeDefined()
    expect(typeof EmailError).toBe('function')
  })
})
