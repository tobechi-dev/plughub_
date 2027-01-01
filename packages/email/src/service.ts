import { createAdapter } from './adapter.js'
import type {
  EmailRecord,
  SendEmailInput,
  SendEmailOptionsInput,
  SendEmailResult,
} from './schemas.js'
import { createInMemoryStore, type EmailStore } from './store.js'
import type { Transport } from './transport.js'

export interface EmailService {
  sendEmail(input: SendEmailInput, options?: SendEmailOptionsInput): Promise<SendEmailResult>
  getEmailStatus(id: string): Promise<EmailRecord | undefined>
}

export interface EmailServiceOptions {
  store?: EmailStore
  now?: () => Date
}

function resolveEmailStore(options: EmailServiceOptions = {}): EmailStore {
  return options.store ?? createInMemoryStore()
}

export function createEmailServiceFromTransport(
  transport: Transport,
  options: EmailServiceOptions = {},
): EmailService {
  const adapter = createAdapter(transport, resolveEmailStore(options), { now: options.now })
  return {
    sendEmail: (input, sendOptions) => adapter.send(input, sendOptions),
    getEmailStatus: (id) => adapter.getStatus(id),
  }
}
