import {
  createEmailServiceFromTransport,
  type EmailService,
  type EmailServiceOptions,
} from '@plughub_/email'
import { resolveSmtpConfig, type SmtpConfig } from './config.js'
import { createNodemailerTransport } from './transports/nodemailer.js'

export type { EmailService }

export function createEmailService(
  config: SmtpConfig,
  options: EmailServiceOptions = {},
): EmailService {
  const resolved = resolveSmtpConfig(config)
  const transport = createNodemailerTransport(resolved)
  return createEmailServiceFromTransport(transport, options)
}
