import { createAdapter, type EmailAdapter } from './adapter.js'
import { type ResendConfig, resolveResendConfig } from './config.js'
import type {
  EmailRecord,
  SendEmailInput,
  SendEmailOptionsInput,
  SendEmailResult,
} from './schemas.js'
import { type EmailServiceOptions, resolveEmailStore } from './store.js'
import { createResendTransport } from './transports/resend.js'

export interface EmailService {
  sendEmail(input: SendEmailInput, options?: SendEmailOptionsInput): Promise<SendEmailResult>
  getEmailStatus(id: string): Promise<EmailRecord | undefined>
}

export function createEmailService(
  config: ResendConfig,
  options: EmailServiceOptions = {},
): EmailService {
  const resolved = resolveResendConfig(config)
  const transport = createResendTransport(resolved)
  const adapter: EmailAdapter = createAdapter(transport, resolveEmailStore(options), {
    now: options.now,
  })

  return {
    sendEmail: (input, sendOptions) => adapter.send(input, sendOptions),
    getEmailStatus: (id) => adapter.getStatus(id),
  }
}
