import { z } from 'zod'
import { formatConfigIssues, omitUndefined, trimmedNonWhitespaceString } from './config-utils.js'
import { EmailError } from './errors.js'

export interface ResendConfig {
  apiKey: string
}

export interface ResolvedResendConfig {
  apiKey: string
}

export const ResendConfigSchema = z.object({
  apiKey: trimmedNonWhitespaceString(512),
})

const LABELS: Record<string, string> = {
  apiKey: 'RESEND_API_KEY',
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
  })
}

export function resolveResendConfig(config: ResendConfig): ResolvedResendConfig {
  const parsed = parseWithLabels(config)
  return {
    apiKey: parsed.apiKey,
  }
}
