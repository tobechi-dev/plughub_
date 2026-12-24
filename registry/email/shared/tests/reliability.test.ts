import { afterEach, describe, expect, it, vi } from 'vitest'
import { EmailError } from '../src/errors.js'
import {
  computeRetryDelay,
  createRequestSignal,
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  MAX_RETRY_DELAY_MS,
  parseRetryAfter,
  runWithRetries,
  sleep,
} from '../src/reliability.js'

function retryableError(retryAfterMs?: number): EmailError {
  return new EmailError('Provider temporarily unavailable', {
    code: 'provider_unavailable',
    retryable: true,
    retryAfterMs,
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('email reliability helpers', () => {
  it('exports safe default timeout and retry bounds', () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(10_000)
    expect(DEFAULT_MAX_RETRIES).toBe(2)
    expect(DEFAULT_RETRY_BASE_DELAY_MS).toBe(200)
    expect(MAX_RETRY_DELAY_MS).toBe(5_000)
  })

  it('creates a request signal that times out', () => {
    vi.useFakeTimers()
    const request = createRequestSignal(undefined, 50)

    expect(request.signal.aborted).toBe(false)
    expect(request.didTimeout()).toBe(false)
    expect(request.didAbort()).toBe(false)

    vi.advanceTimersByTime(50)
    expect(request.signal.aborted).toBe(true)
    expect(request.didTimeout()).toBe(true)
    expect(request.didAbort()).toBe(false)
    request.cleanup()
  })

  it('tracks parent aborts including already-aborted signals', () => {
    const controller = new AbortController()
    const request = createRequestSignal(controller.signal, 1000)
    controller.abort(new Error('caller cancelled'))

    expect(request.signal.aborted).toBe(true)
    expect(request.didTimeout()).toBe(false)
    expect(request.didAbort()).toBe(true)
    expect(request.signal.reason).toBeInstanceOf(Error)
    request.cleanup()

    const preAborted = new AbortController()
    preAborted.abort()
    const immediate = createRequestSignal(preAborted.signal, 1000)
    expect(immediate.signal.aborted).toBe(true)
    expect(immediate.didAbort()).toBe(true)
    expect(immediate.didTimeout()).toBe(false)
    immediate.cleanup()
  })

  it('parses Retry-After seconds and HTTP dates with a cap', () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0)

    expect(parseRetryAfter(null, now)).toBeUndefined()
    expect(parseRetryAfter('', now)).toBeUndefined()
    expect(parseRetryAfter('   ', now)).toBeUndefined()
    expect(parseRetryAfter('soon', now)).toBeUndefined()
    expect(parseRetryAfter('-1', now)).toBeUndefined()
    expect(parseRetryAfter('2', now)).toBe(2000)
    expect(parseRetryAfter('1.5', now)).toBe(1500)
    expect(parseRetryAfter('60', now)).toBe(MAX_RETRY_DELAY_MS)
    expect(parseRetryAfter(new Date(now + 3000).toUTCString(), now)).toBe(3000)
    expect(parseRetryAfter(new Date(now + 10_000).toUTCString(), now)).toBe(MAX_RETRY_DELAY_MS)
    expect(parseRetryAfter(new Date(now - 10_000).toUTCString(), now)).toBe(0)
  })

  it('computes capped exponential backoff with jitter', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1)

    expect(computeRetryDelay(0, 200)).toBe(200)
    expect(computeRetryDelay(1, 200)).toBe(400)
    expect(computeRetryDelay(10, 200)).toBe(MAX_RETRY_DELAY_MS)
    expect(computeRetryDelay(0, 200, 750)).toBe(750)
    expect(computeRetryDelay(0, 200, 60_000)).toBe(MAX_RETRY_DELAY_MS)
  })

  it('retries retryable failures up to the configured bound', async () => {
    const operation = vi.fn(async (attempt: number) => {
      if (attempt < 2) throw retryableError()
      return 'ok'
    })

    await expect(runWithRetries(operation, { maxRetries: 2, retryBaseDelayMs: 0 })).resolves.toBe(
      'ok',
    )
    expect(operation).toHaveBeenCalledTimes(3)
  })

  it('stops after maxRetries and returns the last typed error', async () => {
    const operation = vi.fn(async () => {
      throw retryableError()
    })

    const error = await runWithRetries(operation, {
      maxRetries: 1,
      retryBaseDelayMs: 0,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_unavailable')
    expect((error as EmailError).retryable).toBe(true)
    expect(operation).toHaveBeenCalledTimes(2)
  })

  it('does not retry non-retryable failures', async () => {
    const operation = vi.fn(async () => {
      throw new EmailError('SMTP authentication failed', {
        code: 'provider_rejected',
        retryable: false,
      })
    })

    const error = await runWithRetries(operation, {
      maxRetries: 3,
      retryBaseDelayMs: 0,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('provider_rejected')
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('honors Retry-After delays between attempts', async () => {
    vi.useFakeTimers()
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(retryableError(50))
      .mockResolvedValueOnce('retried')

    const pending = runWithRetries(operation, { maxRetries: 1, retryBaseDelayMs: 0 })
    await vi.advanceTimersByTimeAsync(0)
    expect(operation).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(49)
    expect(operation).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toBe('retried')
    expect(operation).toHaveBeenCalledTimes(2)
  })

  it('rejects before the first attempt when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const operation = vi.fn(async () => 'never')

    const error = await runWithRetries(operation, {
      maxRetries: 2,
      retryBaseDelayMs: 0,
      signal: controller.signal,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect(operation).not.toHaveBeenCalled()
  })

  it('aborts retry delays and zero-delay sleeps when signalled', async () => {
    const controller = new AbortController()
    const pending = sleep(1000, controller.signal)
    controller.abort()

    const error = await pending.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')

    const canceled = new AbortController()
    canceled.abort()
    const zero = await sleep(0, canceled.signal).catch((e: unknown) => e)
    expect(zero).toBeInstanceOf(EmailError)
    expect((zero as EmailError).code).toBe('aborted')
    await expect(sleep(0)).resolves.toBeUndefined()
  })
})
