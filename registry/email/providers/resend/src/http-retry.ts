import { MAX_RETRY_DELAY_MS } from '@plughub_/email/provider'

export const DEFAULT_MAX_RETRIES = 2

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const seconds = Number(trimmed)
  if (Number.isFinite(seconds)) {
    if (seconds < 0) return undefined
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)
  }
  const date = Date.parse(trimmed)
  if (Number.isFinite(date)) {
    return Math.min(Math.max(date - now, 0), MAX_RETRY_DELAY_MS)
  }
  return undefined
}
