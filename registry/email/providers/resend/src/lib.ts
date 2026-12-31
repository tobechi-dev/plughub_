import {
  createEmailServiceFromTransport,
  type EmailService,
  type EmailServiceOptions,
} from '@plughub_/email'
import { type ResendConfig, resolveResendConfig } from './config.js'
import { createResendTransport } from './transports/resend.js'

export type { EmailService }

export function createEmailService(
  config: ResendConfig,
  options: EmailServiceOptions = {},
): EmailService {
  const resolved = resolveResendConfig(config)
  const transport = createResendTransport(resolved)
  return createEmailServiceFromTransport(transport, options)
}
