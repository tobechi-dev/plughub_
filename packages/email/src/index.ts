export {
  EmailError,
  type EmailErrorCode,
  type EmailErrorOptions,
  type EmailValidationIssue,
  isEmailError,
} from './errors.js'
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
export {
  createEmailServiceFromTransport,
  type EmailService,
  type EmailServiceOptions,
} from './service.js'
export {
  createInMemoryStore,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  type EmailStore,
  type InMemoryEmailStore,
  type InMemoryStoreOptions,
} from './store.js'
