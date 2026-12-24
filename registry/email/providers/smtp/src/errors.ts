export type EmailErrorCode =
  | 'configuration_error'
  | 'invalid_request'
  | 'provider_error'
  | 'provider_rejected'
  | 'provider_unavailable'
  | 'provider_invalid_response'

export interface EmailValidationIssue {
  path: string
  message: string
}

export interface EmailErrorOptions {
  code: EmailErrorCode
  providerStatus?: number
  issues?: EmailValidationIssue[]
  cause?: unknown
}

export class EmailError extends Error {
  readonly code: EmailErrorCode
  readonly providerStatus?: number
  readonly issues?: EmailValidationIssue[]

  constructor(message: string, options: EmailErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'EmailError'
    this.code = options.code
    this.providerStatus = options.providerStatus
    this.issues = options.issues
  }
}

export function isEmailError(error: unknown): error is EmailError {
  return error instanceof EmailError
}
