export type EmailErrorCode =
  | 'configuration_error'
  | 'invalid_request'
  | 'provider_error'
  | 'provider_rejected'
  | 'provider_unavailable'
  | 'provider_timeout'
  | 'provider_invalid_response'
  | 'aborted'

export interface EmailValidationIssue {
  path: string
  message: string
}

export interface EmailErrorOptions {
  code: EmailErrorCode
  retryable?: boolean
  providerStatus?: number
  retryAfterMs?: number
  issues?: EmailValidationIssue[]
  cause?: unknown
}

export class EmailError extends Error {
  readonly code: EmailErrorCode
  readonly retryable: boolean
  readonly providerStatus?: number
  readonly retryAfterMs?: number
  readonly issues?: EmailValidationIssue[]

  constructor(message: string, options: EmailErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'EmailError'
    this.code = options.code
    this.retryable = options.retryable ?? false
    this.providerStatus = options.providerStatus
    this.retryAfterMs = options.retryAfterMs
    this.issues = options.issues
  }
}

export function isEmailError(error: unknown): error is EmailError {
  return error instanceof EmailError
}
