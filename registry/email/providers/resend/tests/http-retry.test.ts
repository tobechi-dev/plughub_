import { MAX_RETRY_DELAY_MS } from '@plughub_/email/provider'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MAX_RETRIES, isRetryableHttpStatus, parseRetryAfter } from '../src/http-retry.js'

describe('Resend HTTP retry ownership', () => {
  it('owns the default retry budget and classifies retryable HTTP statuses', () => {
    expect(DEFAULT_MAX_RETRIES).toBe(2)
    expect(isRetryableHttpStatus(408)).toBe(true)
    expect(isRetryableHttpStatus(429)).toBe(true)
    expect(isRetryableHttpStatus(500)).toBe(true)
    expect(isRetryableHttpStatus(503)).toBe(true)
    expect(isRetryableHttpStatus(400)).toBe(false)
    expect(isRetryableHttpStatus(401)).toBe(false)
    expect(isRetryableHttpStatus(404)).toBe(false)
    expect(isRetryableHttpStatus(422)).toBe(false)
  })

  it('parses Retry-After seconds and HTTP dates capped by the canonical maximum', () => {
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
})
