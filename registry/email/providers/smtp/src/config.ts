import { z } from 'zod'
import {
  booleanFromUnknown,
  boundedInteger,
  formatConfigIssues,
  omitUndefined,
  optionalBooleanFromUnknown,
  secretRequiredString,
  trimmedNonWhitespaceString,
  trimmedRequiredString,
} from './config-utils.js'
import { EmailError } from './errors.js'
import { DEFAULT_RETRY_BASE_DELAY_MS, DEFAULT_TIMEOUT_MS } from './reliability.js'

/** SMTP sends are non-idempotent; retries are opt-in. */
export const DEFAULT_SMTP_MAX_RETRIES = 0

export interface SmtpConfig {
  host: string
  /** SMTP port. Defaults to 587. */
  port?: number
  user: string
  password: string
  /** Implicit TLS on connect. Defaults to false. */
  secure?: boolean
  /** Require STARTTLS when not using implicit TLS. Defaults to false. */
  requireTLS?: boolean
  /** Connection, greeting, and socket timeout in milliseconds. Defaults to 10000. */
  timeoutMs?: number
  /** Maximum retry attempts for transient failures. Defaults to 0. */
  maxRetries?: number
  /** Base retry backoff in milliseconds. Defaults to 200. */
  retryBaseDelayMs?: number
}

export interface ResolvedSmtpConfig {
  host: string
  port: number
  user: string
  password: string
  secure: boolean
  requireTLS: boolean
  timeoutMs: number
  maxRetries: number
  retryBaseDelayMs: number
}

export const SmtpConfigSchema = z.object({
  host: trimmedNonWhitespaceString(255),
  port: boundedInteger({ min: 1, max: 65_535, defaultValue: 587 }),
  user: trimmedRequiredString(1024),
  password: secretRequiredString(4096),
  secure: booleanFromUnknown(false),
  requireTLS: optionalBooleanFromUnknown(),
  timeoutMs: boundedInteger({ min: 1, max: 300_000 }),
  maxRetries: boundedInteger({ min: 0, max: 5 }),
  retryBaseDelayMs: boundedInteger({ min: 0, max: 60_000 }),
})

const LABELS: Record<string, string> = {
  host: 'SMTP_HOST',
  port: 'SMTP_PORT',
  user: 'SMTP_USER',
  password: 'SMTP_PASSWORD',
  secure: 'SMTP_SECURE',
  requireTLS: 'SMTP_REQUIRE_TLS',
  timeoutMs: 'SMTP_TIMEOUT_MS',
  maxRetries: 'SMTP_MAX_RETRIES',
  retryBaseDelayMs: 'SMTP_RETRY_BASE_DELAY_MS',
}

function parseWithLabels(input: unknown): SmtpConfig {
  const result = SmtpConfigSchema.safeParse(input)
  if (!result.success) {
    throw new EmailError(formatConfigIssues('SMTP', result.error.issues, LABELS), {
      code: 'configuration_error',
    })
  }
  return omitUndefined(result.data) as SmtpConfig
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig {
  return parseWithLabels({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    user: env.SMTP_USER,
    password: env.SMTP_PASSWORD,
    secure: env.SMTP_SECURE,
    requireTLS: env.SMTP_REQUIRE_TLS,
    timeoutMs: env.SMTP_TIMEOUT_MS,
    maxRetries: env.SMTP_MAX_RETRIES,
    retryBaseDelayMs: env.SMTP_RETRY_BASE_DELAY_MS,
  })
}

export function resolveSmtpConfig(config: SmtpConfig): ResolvedSmtpConfig {
  const parsed = parseWithLabels(config)
  return {
    host: parsed.host,
    port: parsed.port ?? 587,
    user: parsed.user,
    password: parsed.password,
    secure: parsed.secure ?? false,
    requireTLS: parsed.requireTLS ?? false,
    timeoutMs: parsed.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxRetries: parsed.maxRetries ?? DEFAULT_SMTP_MAX_RETRIES,
    retryBaseDelayMs: parsed.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS,
  }
}
