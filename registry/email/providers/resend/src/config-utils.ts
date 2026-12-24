import { z } from 'zod'

// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally reject C0 control characters
const UNSAFE_CONTROL_CHARACTERS = /[\u0000-\u0008\u000a-\u001f\u007f]/

export interface ZodLikeIssue {
  path: readonly PropertyKey[]
  message: string
}

export function trimmedRequiredString(maxLength = 4096) {
  return z
    .string()
    .trim()
    .min(1, 'is required')
    .max(maxLength, `must be at most ${maxLength} characters`)
    .refine(
      (value) => !UNSAFE_CONTROL_CHARACTERS.test(value),
      'must not contain control characters',
    )
}

export function trimmedNonWhitespaceString(maxLength = 4096) {
  return trimmedRequiredString(maxLength).refine(
    (value) => !/\s/.test(value),
    'must not contain whitespace',
  )
}

export function secretRequiredString(maxLength = 4096) {
  return z
    .string()
    .refine((value) => value.trim().length > 0, 'is required')
    .refine((value) => value.length <= maxLength, `must be at most ${maxLength} characters`)
    .refine(
      (value) => !UNSAFE_CONTROL_CHARACTERS.test(value),
      'must not contain control characters',
    )
}

export function booleanFromUnknown(defaultValue = false) {
  return z
    .unknown()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === null) return defaultValue
      if (typeof value === 'boolean') return value
      if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase()
        if (normalized === '') return defaultValue
        if (
          normalized === 'true' ||
          normalized === '1' ||
          normalized === 'yes' ||
          normalized === 'on'
        ) {
          return true
        }
        if (
          normalized === 'false' ||
          normalized === '0' ||
          normalized === 'no' ||
          normalized === 'off'
        ) {
          return false
        }
      }
      ctx.addIssue({
        code: 'custom',
        message: 'must be a boolean (true/false, 1/0, yes/no, on/off)',
      })
      return z.NEVER
    })
}

export function optionalBooleanFromUnknown() {
  return z
    .unknown()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === null) return undefined
      if (typeof value === 'boolean') return value
      if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase()
        if (normalized === '') return undefined
        if (
          normalized === 'true' ||
          normalized === '1' ||
          normalized === 'yes' ||
          normalized === 'on'
        ) {
          return true
        }
        if (
          normalized === 'false' ||
          normalized === '0' ||
          normalized === 'no' ||
          normalized === 'off'
        ) {
          return false
        }
      }
      ctx.addIssue({
        code: 'custom',
        message: 'must be a boolean (true/false, 1/0, yes/no, on/off)',
      })
      return z.NEVER
    })
}

export function boundedInteger(options: { min: number; max: number; defaultValue?: number }) {
  return z
    .unknown()
    .optional()
    .transform((value, ctx) => {
      if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim() === '')
      ) {
        return options.defaultValue
      }
      const numeric =
        typeof value === 'number'
          ? value
          : typeof value === 'string'
            ? Number(value.trim())
            : Number.NaN
      if (!Number.isInteger(numeric) || numeric < options.min || numeric > options.max) {
        ctx.addIssue({
          code: 'custom',
          message: `must be an integer between ${options.min} and ${options.max}`,
        })
        return z.NEVER
      }
      return numeric
    })
}

export function formatConfigIssues(
  providerName: string,
  issues: readonly ZodLikeIssue[],
  labels: Record<string, string>,
): string {
  const lines = issues.map((issue) => {
    const field = String(issue.path[0] ?? '')
    const label = labels[field] ?? (field || '(root)')
    return `  - ${label}: ${issue.message}`
  })
  return `Invalid ${providerName} configuration:\n${lines.join('\n')}`
}

export function omitUndefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>
}
