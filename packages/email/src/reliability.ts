import { EmailError } from './errors.js'

export const DEFAULT_TIMEOUT_MS = 10_000
export const DEFAULT_RETRY_BASE_DELAY_MS = 200
export const MAX_RETRY_DELAY_MS = 5_000

export interface RequestSignal {
  signal: AbortSignal
  cleanup: () => void
  didTimeout: () => boolean
  didAbort: () => boolean
}

export function createRequestSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number,
): RequestSignal {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('timeoutMs must be a positive finite number')
  }
  const controller = new AbortController()
  let timedOut = false
  let aborted = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const onParentAbort = (): void => {
    aborted = true
    controller.abort(parentSignal?.reason)
  }

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort()
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true })
    }
  }

  if (!controller.signal.aborted) {
    timer = setTimeout(() => {
      timedOut = true
      controller.abort(new Error('Request timed out'))
    }, timeoutMs)
    timer.unref?.()
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer !== undefined) clearTimeout(timer)
      parentSignal?.removeEventListener('abort', onParentAbort)
    },
    didTimeout: () => timedOut,
    didAbort: () => aborted,
  }
}

function computeRetryDelay(attempt: number, baseDelayMs: number, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined) return Math.min(retryAfterMs, MAX_RETRY_DELAY_MS)
  const exponential = baseDelayMs * 2 ** attempt
  const jitter = 0.5 + Math.random() * 0.5
  return Math.min(Math.round(exponential * jitter), MAX_RETRY_DELAY_MS)
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    if (signal?.aborted) {
      return Promise.reject(new EmailError('Email request was aborted', { code: 'aborted' }))
    }
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new EmailError('Email request was aborted', { code: 'aborted' }))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(new EmailError('Email request was aborted', { code: 'aborted' }))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface RetryOptions {
  maxRetries: number
  retryBaseDelayMs: number
  signal?: AbortSignal
}

export async function runWithRetries<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  if (
    typeof options.maxRetries !== 'number' ||
    !Number.isInteger(options.maxRetries) ||
    options.maxRetries < 0
  ) {
    throw new RangeError('maxRetries must be a non-negative integer')
  }
  if (
    typeof options.retryBaseDelayMs !== 'number' ||
    !Number.isFinite(options.retryBaseDelayMs) ||
    options.retryBaseDelayMs < 0
  ) {
    throw new RangeError('retryBaseDelayMs must be a non-negative finite number')
  }
  const maxRetries = options.maxRetries
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (options.signal?.aborted) {
      throw new EmailError('Email request was aborted', { code: 'aborted' })
    }
    try {
      return await operation(attempt)
    } catch (error) {
      lastError = error
      if (options.signal?.aborted) {
        throw new EmailError('Email request was aborted', { code: 'aborted', cause: error })
      }
      if (error instanceof EmailError && error.code === 'aborted') {
        throw error
      }
      if (!(error instanceof EmailError) || !error.retryable || attempt >= maxRetries) {
        throw error
      }
      const delay = computeRetryDelay(attempt, options.retryBaseDelayMs, error.retryAfterMs)
      await sleep(delay, options.signal)
    }
  }
  throw lastError
}
