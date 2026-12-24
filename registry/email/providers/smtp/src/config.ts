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
}

export interface ResolvedSmtpConfig {
  host: string
  port: number
  user: string
  password: string
  secure: boolean
  requireTLS: boolean
}

export const SmtpConfigSchema = z.object({
  host: trimmedNonWhitespaceString(255),
  port: boundedInteger({ min: 1, max: 65_535, defaultValue: 587 }),
  user: trimmedRequiredString(1024),
  password: secretRequiredString(4096),
  secure: booleanFromUnknown(false),
  requireTLS: optionalBooleanFromUnknown(),
})

const LABELS: Record<string, string> = {
  host: 'SMTP_HOST',
  port: 'SMTP_PORT',
  user: 'SMTP_USER',
  password: 'SMTP_PASSWORD',
  secure: 'SMTP_SECURE',
  requireTLS: 'SMTP_REQUIRE_TLS',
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
  }
}
