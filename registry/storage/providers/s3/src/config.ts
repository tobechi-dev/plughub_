import { z } from 'zod'
import { StorageError } from './errors.js'
import { hasControlCharacters } from './validation.js'

export const DEFAULT_REGION = 'us-east-1'
export const DEFAULT_PRESIGN_EXPIRY_SECONDS = 3600
export const MIN_PRESIGN_EXPIRY_SECONDS = 1
export const MAX_PRESIGN_EXPIRY_SECONDS = 60 * 60 * 24 * 7

export interface S3Config {
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  /** AWS region name. Defaults to us-east-1. */
  region?: string
  /** Default presigned URL lifetime in seconds (1..604800). Defaults to 3600. */
  presignExpiresInSeconds?: number
}

export interface ResolvedS3Config {
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  region: string
  presignExpiresInSeconds: number
}

function requiredTrimmedString(maxLength: number) {
  return z
    .string()
    .trim()
    .min(1, 'is required')
    .max(maxLength, `must be at most ${maxLength} characters`)
    .refine((value) => !hasControlCharacters(value), 'must not contain control characters')
}

export const S3ConfigSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .min(1, 'is required')
    .max(2048, 'must be at most 2048 characters')
    .refine((value) => !hasControlCharacters(value), 'must not contain control characters')
    .refine((value) => {
      try {
        const url = new URL(value)
        return url.protocol === 'http:' || url.protocol === 'https:'
      } catch {
        return false
      }
    }, 'must be an http:// or https:// URL'),
  accessKeyId: requiredTrimmedString(1024),
  secretAccessKey: z
    .string()
    .refine((value) => value.trim().length > 0, 'is required')
    .refine((value) => value.length <= 4096, 'must be at most 4096 characters')
    .refine((value) => !hasControlCharacters(value), 'must not contain control characters'),
  region: z
    .string()
    .trim()
    .min(1, 'must not be empty')
    .max(64, 'must be at most 64 characters')
    .refine((value) => !/\s/.test(value), 'must not contain whitespace')
    .refine((value) => !hasControlCharacters(value), 'must not contain control characters')
    .default(DEFAULT_REGION),
  presignExpiresInSeconds: z
    .number()
    .int('must be an integer')
    .min(MIN_PRESIGN_EXPIRY_SECONDS, `must be at least ${MIN_PRESIGN_EXPIRY_SECONDS}`)
    .max(MAX_PRESIGN_EXPIRY_SECONDS, `must be at most ${MAX_PRESIGN_EXPIRY_SECONDS}`)
    .default(DEFAULT_PRESIGN_EXPIRY_SECONDS),
})

const LABELS: Record<string, string> = {
  endpoint: 'S3_ENDPOINT',
  accessKeyId: 'S3_ACCESS_KEY_ID',
  secretAccessKey: 'S3_SECRET_ACCESS_KEY',
  region: 'S3_REGION',
  presignExpiresInSeconds: 'S3_PRESIGN_EXPIRY_SECONDS',
}

function parseIntegerEnv(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return Number.NaN
  return Number(trimmed)
}

export function resolveS3Config(config: S3Config): ResolvedS3Config {
  const result = S3ConfigSchema.safeParse(config)
  if (!result.success) {
    const lines = result.error.issues.map((issue) => {
      const field = String(issue.path[0] ?? '')
      const label = LABELS[field] ?? (field || '(root)')
      return `  - ${label}: ${issue.message}`
    })
    throw new StorageError('configuration_error', `Invalid S3 configuration:\n${lines.join('\n')}`)
  }
  return result.data
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): S3Config {
  return resolveS3Config({
    endpoint: env.S3_ENDPOINT as string,
    accessKeyId: env.S3_ACCESS_KEY_ID as string,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY as string,
    region: env.S3_REGION,
    presignExpiresInSeconds: parseIntegerEnv(env.S3_PRESIGN_EXPIRY_SECONDS),
  })
}
