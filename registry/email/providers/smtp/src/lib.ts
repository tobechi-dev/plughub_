import { createAdapter, type EmailAdapter } from './adapter.js'
import { resolveSmtpConfig, type SmtpConfig } from './config.js'
import type {
  EmailRecord,
  SendEmailInput,
  SendEmailOptionsInput,
  SendEmailResult,
} from './schemas.js'
import { type EmailServiceOptions, resolveEmailStore } from './store.js'
import { createNodemailerTransport } from './transports/nodemailer.js'

export interface EmailService {
  sendEmail(input: SendEmailInput, options?: SendEmailOptionsInput): Promise<SendEmailResult>
  getEmailStatus(id: string): Promise<EmailRecord | undefined>
}

/**
 * Create an in-process email service.
 *
 * Unlike the HTTP server in `main.ts`, this runs entirely in the caller's
 * process — no port, no separate deployment. Use it when your app and the
 * provider share a runtime (Node, Next.js server actions, etc.).
 *
 * For polyglot setups or service isolation, run the HTTP service instead.
 */
export function createEmailService(
  config: SmtpConfig,
  options: EmailServiceOptions = {},
): EmailService {
  const resolved = resolveSmtpConfig(config)
  const transport = createNodemailerTransport(resolved)
  const adapter: EmailAdapter = createAdapter(transport, resolveEmailStore(options), {
    now: options.now,
  })

  return {
    sendEmail: (input, sendOptions) => adapter.send(input, sendOptions),
    getEmailStatus: (id) => adapter.getStatus(id),
  }
}
