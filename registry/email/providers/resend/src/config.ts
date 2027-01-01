import { EmailError } from '@plughub_/email'
import {
  boundedInteger,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  formatConfigIssues,
  omitUndefined,
  trimmedNonWhitespaceString,
} from '@plughub_/email/provider'
import { z } from 'zod'
import { DEFAULT_MAX_RETRIES } from './http-retry.js'

export interface ResendConfig {
  apiKey: string
  /** Request timeout in milliseconds. Defaults to 10000. */
  timeoutMs?: number
  /** Maximum retry attempts for transient failures. Defaults to 2. */
  maxRetries?: number
  /** Base retry backoff in milliseconds. Defaults to 200. */
  retryBaseDelayMs?: number
}

export interface ResolvedResendConfig {
  apiKey: string
  timeoutMs: number
  maxRetries: number
  retryBaseDelayMs: number
}

export const ResendConfigSchema = z.object({
  apiKey: trimmedNonWhitespaceString(512),
  timeoutMs: boundedInteger({ min: 1, max: 300_000 }),
  maxRetries: boundedInteger({ min: 0, max: 5 }),
  retryBaseDelayMs: boundedInteger({ min: 0, max: 60_000 }),
})

const LABELS: Record<string, string> = {
  apiKey: 'RESEND_API_KEY',
  timeoutMs: 'RESEND_TIMEOUT_MS',
  maxRetries: 'RESEND_MAX_RETRIES',
  retryBaseDelayMs: 'RESEND_RETRY_BASE_DELAY_MS',
}

function parseWithLabels(input: unknown): ResendConfig {
  const result = ResendConfigSchema.safeParse(input)
  if (!result.success) {
    throw new EmailError(formatConfigIssues('Resend', result.error.issues, LABELS), {
      code: 'configuration_error',
    })
  }
  return omitUndefined(result.data) as ResendConfig
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ResendConfig {
  return parseWithLabels({
    apiKey: env.RESEND_API_KEY,
    timeoutMs: env.RESEND_TIMEOUT_MS,
    maxRetries: env.RESEND_MAX_RETRIES,
    retryBaseDelayMs: env.RESEND_RETRY_BASE_DELAY_MS,
  })
}

export function resolveResendConfig(config: ResendConfig): ResolvedResendConfig {
  const parsed = parseWithLabels(config)
  return {
    apiKey: parsed.apiKey,
    timeoutMs: parsed.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxRetries: parsed.maxRetries ?? DEFAULT_MAX_RETRIES,
    retryBaseDelayMs: parsed.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS,
  }
}
