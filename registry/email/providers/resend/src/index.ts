export { createAdapter, type EmailAdapter, formatAddress } from './adapter.js'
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
  type SendEmailResult,
  SendEmailResultSchema,
} from './schemas.js'
export { createServer } from './server.js'
export { createInMemoryStore, type EmailStore } from './store.js'
export type { OutgoingMail, Transport } from './transport.js'
export { createResendTransport } from './transports/resend.js'
