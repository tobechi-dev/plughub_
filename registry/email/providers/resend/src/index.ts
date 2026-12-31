export {
  type Attachment,
  AttachmentSchema,
  createInMemoryStore,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  type EmailAddress,
  EmailAddressSchema,
  EmailError,
  type EmailErrorCode,
  type EmailErrorOptions,
  type EmailRecord,
  EmailRecordSchema,
  type EmailServiceOptions,
  type EmailStatus,
  EmailStatusSchema,
  type EmailStore,
  type EmailValidationIssue,
  ErrorSchema,
  type InMemoryEmailStore,
  type InMemoryStoreOptions,
  isEmailError,
  type SendEmailInput,
  SendEmailInputSchema,
  type SendEmailOptions,
  type SendEmailOptionsInput,
  type SendEmailResult,
  SendEmailResultSchema,
} from '@plughub_/email'
export type {
  OutgoingMail,
  Transport,
  TransportSendOptions,
} from '@plughub_/email/provider'
export {
  type AdapterOptions,
  createAdapter,
  DEFAULT_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  type EmailAdapter,
  formatAddress,
} from '@plughub_/email/provider'
export {
  loadConfig,
  type ResendConfig,
  ResendConfigSchema,
  type ResolvedResendConfig,
  resolveResendConfig,
} from './config.js'
export { DEFAULT_MAX_RETRIES } from './http-retry.js'
export { createEmailService, type EmailService } from './lib.js'
export { createResendTransport } from './transports/resend.js'
