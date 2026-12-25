import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { type ResolvedS3Config, resolveS3Config, type S3Config } from './config.js'
import { StorageError } from './errors.js'
import { hasControlCharacters } from './validation.js'

export {
  DEFAULT_PRESIGN_EXPIRY_SECONDS,
  MAX_PRESIGN_EXPIRY_SECONDS,
  MIN_PRESIGN_EXPIRY_SECONDS,
} from './config.js'

const BUCKET_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/

export interface UploadFileResult {
  bucket: string
  key: string
  etag?: string
  versionId?: string
  contentType: string
}

export interface GetDownloadUrlOptions {
  /** Presigned URL lifetime in seconds (1..604800). Defaults to config/default 3600. */
  expiresInSeconds?: number
}

export interface StorageService {
  uploadFile(
    bucket: string,
    key: string,
    body: Buffer | Uint8Array,
    contentType?: string,
  ): Promise<UploadFileResult>
  getDownloadUrl(bucket: string, key: string, options?: GetDownloadUrlOptions): Promise<string>
  deleteFile(bucket: string, key: string): Promise<void>
  /** Release the underlying S3 client resources. Safe to call more than once. */
  close(): void
  /** Alias for `close()`. */
  destroy(): void
  /** Alias for `close()`. */
  dispose(): void
}

export function validateBucket(bucket: string): void {
  if (typeof bucket !== 'string' || bucket.length === 0) {
    throw new StorageError('invalid_bucket', 'Invalid S3 bucket: bucket is required')
  }
  if (
    bucket.length < 3 ||
    bucket.length > 63 ||
    !BUCKET_PATTERN.test(bucket) ||
    bucket.includes('..') ||
    IPV4_PATTERN.test(bucket)
  ) {
    throw new StorageError(
      'invalid_bucket',
      'Invalid S3 bucket: use 3-63 lowercase letters, numbers, dots, or hyphens (no adjacent dots or IP addresses)',
    )
  }
}

export function validateKey(key: string): void {
  if (typeof key !== 'string' || key.length === 0) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key is required')
  }
  if (Buffer.byteLength(key, 'utf8') > 1024) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key must be at most 1024 bytes')
  }
  if (hasControlCharacters(key)) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key must not contain control characters')
  }
  if (key.startsWith('/')) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key must not start with "/"')
  }
  if (key.includes('\\')) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key must not contain backslashes')
  }
  if (key.includes('//')) {
    throw new StorageError('invalid_key', 'Invalid S3 key: key must not contain "//"')
  }
  const segments = key.split('/')
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new StorageError(
      'invalid_key',
      'Invalid S3 key: key must not contain "." or ".." path segments',
    )
  }
}

function validateContentType(contentType: string | undefined): string {
  if (contentType === undefined) return 'application/octet-stream'
  if (
    typeof contentType !== 'string' ||
    contentType.length === 0 ||
    contentType.length > 255 ||
    !/^[\x20-\x7e]+$/.test(contentType)
  ) {
    throw new StorageError(
      'invalid_content_type',
      'Invalid S3 content type: use 1-255 printable ASCII characters',
    )
  }
  return contentType
}

function validateExpiry(expiresInSeconds: number): number {
  if (
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < 1 ||
    expiresInSeconds > 60 * 60 * 24 * 7
  ) {
    throw new StorageError(
      'invalid_expiry',
      'Invalid presign expiry: expiresInSeconds must be an integer between 1 and 604800',
    )
  }
  return expiresInSeconds
}

export function createStorageService(config: S3Config): StorageService {
  const resolved: ResolvedS3Config = resolveS3Config(config)
  const client = new S3Client({
    endpoint: resolved.endpoint,
    region: resolved.region,
    credentials: {
      accessKeyId: resolved.accessKeyId,
      secretAccessKey: resolved.secretAccessKey,
    },
    forcePathStyle: true,
  })

  const close = (): void => {
    client.destroy()
  }

  return {
    async uploadFile(bucket, key, body, contentType) {
      validateBucket(bucket)
      validateKey(key)
      if (!(body instanceof Uint8Array)) {
        throw new StorageError('invalid_body', 'Invalid S3 body: expected a Buffer or Uint8Array')
      }
      const resolvedContentType = validateContentType(contentType)
      const output = await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: resolvedContentType,
        }),
      )
      return {
        bucket,
        key,
        etag: output?.ETag,
        versionId: output?.VersionId,
        contentType: resolvedContentType,
      }
    },

    async getDownloadUrl(bucket, key, options = {}) {
      validateBucket(bucket)
      validateKey(key)
      const expiresIn = validateExpiry(options.expiresInSeconds ?? resolved.presignExpiresInSeconds)
      const command = new GetObjectCommand({ Bucket: bucket, Key: key })
      return getSignedUrl(client, command, { expiresIn })
    },

    async deleteFile(bucket, key) {
      validateBucket(bucket)
      validateKey(key)
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    },

    close,
    destroy: close,
    dispose: close,
  }
}
