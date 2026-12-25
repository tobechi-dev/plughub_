export type StorageErrorCode =
  | 'configuration_error'
  | 'invalid_bucket'
  | 'invalid_key'
  | 'invalid_body'
  | 'invalid_content_type'
  | 'invalid_expiry'

export class StorageError extends Error {
  readonly code: StorageErrorCode

  constructor(code: StorageErrorCode, message: string) {
    super(message)
    this.name = 'StorageError'
    this.code = code
  }
}

export function isStorageError(error: unknown): error is StorageError {
  return error instanceof StorageError
}
