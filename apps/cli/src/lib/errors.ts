export type CliErrorCode =
  | 'REGISTRY_NOT_FOUND'
  | 'INVALID_REGISTRY'
  | 'UNKNOWN_CAPABILITY'
  | 'UNKNOWN_PROVIDER'
  | 'MULTIPLE_PROVIDERS'
  | 'NO_PROVIDERS'
  | 'TARGET_EXISTS'
  | 'SCAFFOLD_FAILED'
  | 'NON_INTERACTIVE'
  | 'INVALID_ARGUMENT'
  | 'INVALID_PROJECT_METADATA'
  | 'INVALID_REGISTRY_METADATA'
  | 'BACKUP_FAILED'
  | 'METADATA_WRITE_FAILED'
  | 'INTERNAL_ERROR'

export interface CliErrorOptions {
  hint?: string
  details?: Record<string, unknown>
}

export class CliError extends Error {
  readonly code: CliErrorCode
  readonly hint?: string
  readonly details?: Record<string, unknown>

  constructor(code: CliErrorCode, message: string, options: CliErrorOptions = {}) {
    super(message)
    this.name = 'CliError'
    this.code = code
    this.hint = options.hint
    this.details = options.details
  }
}

export function isCliError(error: unknown): error is CliError {
  return error instanceof CliError
}

export interface JsonErrorPayload {
  error: {
    code: string
    message: string
    hint?: string
    details?: Record<string, unknown>
  }
}

export function formatErrorJson(error: CliError): string {
  const payload: JsonErrorPayload = {
    error: {
      code: error.code,
      message: error.message,
    },
  }
  if (error.hint) payload.error.hint = error.hint
  if (error.details) payload.error.details = error.details
  return JSON.stringify(payload)
}
