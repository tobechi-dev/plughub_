export {
  type AdapterOptions,
  createAdapter,
  type EmailAdapter,
  formatAddress,
} from './adapter.js'
export {
  loadConfig,
  type ResendConfig,
  ResendConfigSchema,
  type ResolvedResendConfig,
  resolveResendConfig,
} from './config.js'
export {
  EmailError,
  type EmailErrorCode,
  type EmailErrorOptions,
  type EmailValidationIssue,
  isEmailError,
} from './errors.js'
export { createEmailService, type EmailService } from './lib.js'
export {
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
} from './reliability.js'
export {
  type Attachment,
  AttachmentSchema,
  type EmailAddress,
  EmailAddressSchema,
  type EmailRecord,
  EmailRecordSchema,
  type EmailStatus,
  EmailStatusSchema,
  ErrorSchema,
  type SendEmailInput,
  SendEmailInputSchema,
  type SendEmailOptions,
  type SendEmailOptionsInput,
  type SendEmailResult,
  SendEmailResultSchema,
} from './schemas.js'
export { createServer } from './server.js'
export {
  createInMemoryStore,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  type EmailServiceOptions,
  type EmailStore,
  type InMemoryEmailStore,
  type InMemoryStoreOptions,
} from './store.js'
export type { OutgoingMail, Transport, TransportSendOptions } from './transport.js'
export { createResendTransport } from './transports/resend.js'
