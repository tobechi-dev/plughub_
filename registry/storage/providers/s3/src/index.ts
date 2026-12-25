export {
  DEFAULT_PRESIGN_EXPIRY_SECONDS,
  DEFAULT_REGION,
  loadConfig,
  MAX_PRESIGN_EXPIRY_SECONDS,
  MIN_PRESIGN_EXPIRY_SECONDS,
  type ResolvedS3Config,
  resolveS3Config,
  type S3Config,
  S3ConfigSchema,
} from './config.js'
export { isStorageError, StorageError, type StorageErrorCode } from './errors.js'
export {
  createStorageService,
  type GetDownloadUrlOptions,
  type StorageService,
  type UploadFileResult,
  validateBucket,
  validateKey,
} from './lib.js'
