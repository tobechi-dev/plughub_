import { afterEach, describe, expect, it, vi } from 'vitest'
import { EmailError } from '../src/index.js'
import {
  createRequestSignal,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  MAX_RETRY_DELAY_MS,
  runWithRetries,
} from '../src/provider.js'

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

  it('clears timeout timers and parent listeners on cleanup', () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const request = createRequestSignal(controller.signal, 50)

    request.cleanup()
    vi.advanceTimersByTime(100)
    expect(request.signal.aborted).toBe(false)
    controller.abort()
    expect(request.signal.aborted).toBe(false)
    expect(request.didTimeout()).toBe(false)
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

  it('does not retry non-EmailError failures', async () => {
    const operation = vi.fn(async () => {
      throw new Error('plain error')
    })

    const error = await runWithRetries(operation, {
      maxRetries: 3,
      retryBaseDelayMs: 0,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(EmailError)
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('computes capped exponential backoff with jitter internally', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(1)

    // First retry: 200ms base * 2^0 * jitter(1) = 200ms.
    const first = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(retryableError())
      .mockResolvedValueOnce('ok')
    const firstPending = runWithRetries(first, { maxRetries: 1, retryBaseDelayMs: 200 })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(199)
    expect(first).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(firstPending).resolves.toBe('ok')
    expect(first).toHaveBeenCalledTimes(2)

    // Second retry: 200ms first delay, then 200ms * 2^1 * jitter(1) = 400ms.
    const second = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(retryableError())
      .mockRejectedValueOnce(retryableError())
      .mockResolvedValueOnce('ok')
    const secondPending = runWithRetries(second, { maxRetries: 2, retryBaseDelayMs: 200 })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(second).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(399)
    expect(second).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    await expect(secondPending).resolves.toBe('ok')
    expect(second).toHaveBeenCalledTimes(3)

    // Capped retry delay: 4000ms first delay, then min(4000ms * 2^1, 5000ms) = 5000ms.
    const capped = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(retryableError())
      .mockRejectedValueOnce(retryableError())
      .mockResolvedValueOnce('ok')
    const cappedPending = runWithRetries(capped, { maxRetries: 2, retryBaseDelayMs: 4000 })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(4000)
    expect(capped).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(MAX_RETRY_DELAY_MS - 1)
    expect(capped).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    await expect(cappedPending).resolves.toBe('ok')
    expect(capped).toHaveBeenCalledTimes(3)
  })

  it('honors retryAfterMs delays between attempts', async () => {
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

  it('caps retryAfterMs at the max delay', async () => {
    vi.useFakeTimers()
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(retryableError(60_000))
      .mockResolvedValueOnce('ok')

    const pending = runWithRetries(operation, { maxRetries: 1, retryBaseDelayMs: 0 })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(MAX_RETRY_DELAY_MS - 1)
    expect(operation).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toBe('ok')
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

  it('aborts retry delays and zero-delay waits when signalled', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const pending = runWithRetries(
      async () => {
        throw retryableError()
      },
      { maxRetries: 2, retryBaseDelayMs: 1000, signal: controller.signal },
    )
    const settled = pending.catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(0)
    controller.abort()
    const error = await settled
    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')

    const zeroAbort = new AbortController()
    zeroAbort.abort()
    const zeroError = await runWithRetries(
      async () => {
        throw retryableError()
      },
      { maxRetries: 0, retryBaseDelayMs: 0, signal: zeroAbort.signal },
    ).catch((e: unknown) => e)
    expect(zeroError).toBeInstanceOf(EmailError)
    expect((zeroError as EmailError).code).toBe('aborted')
  })

  it('converts an aborted signal after a failed attempt into an aborted error', async () => {
    const controller = new AbortController()
    const operation = vi.fn(async () => {
      controller.abort()
      throw retryableError()
    })

    const error = await runWithRetries(operation, {
      maxRetries: 2,
      retryBaseDelayMs: 0,
      signal: controller.signal,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect((error as EmailError).cause).toBeInstanceOf(EmailError)
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('does not rethrow aborted EmailError as retryable', async () => {
    const operation = vi.fn(async () => {
      throw new EmailError('Email request was aborted', { code: 'aborted' })
    })

    const error = await runWithRetries(operation, {
      maxRetries: 2,
      retryBaseDelayMs: 0,
    }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(EmailError)
    expect((error as EmailError).code).toBe('aborted')
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid maxRetries values before invoking the operation', async () => {
    for (const maxRetries of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      1.5,
      -1,
    ]) {
      const operation = vi.fn(async () => 'never')
      const error = await runWithRetries(operation, {
        maxRetries,
        retryBaseDelayMs: 0,
      }).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(RangeError)
      expect((error as RangeError).message).toBe('maxRetries must be a non-negative integer')
      expect(operation).not.toHaveBeenCalled()
    }
  })

  it('rejects invalid retryBaseDelayMs values before invoking the operation', async () => {
    for (const retryBaseDelayMs of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
    ]) {
      const operation = vi.fn(async () => 'never')
      const error = await runWithRetries(operation, {
        maxRetries: 0,
        retryBaseDelayMs,
      }).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(RangeError)
      expect((error as RangeError).message).toBe(
        'retryBaseDelayMs must be a non-negative finite number',
      )
      expect(operation).not.toHaveBeenCalled()
    }
  })

  it('rejects invalid timeoutMs values in createRequestSignal', () => {
    for (const timeoutMs of [
      0,
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(() => createRequestSignal(undefined, timeoutMs)).toThrowError(
        'timeoutMs must be a positive finite number',
      )
    }
  })
})
