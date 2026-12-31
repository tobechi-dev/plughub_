import { z } from 'zod'

// Reject CR, LF, NUL, and other C0 control characters (except tab) plus DEL.
// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally reject C0 control characters
const UNSAFE_CONTROL_CHARACTERS = /[\u0000-\u0008\u000a-\u001f\u007f]/

const RESERVED_HEADER_NAMES = new Set([
  'authorization',
  'bcc',
  'cc',
  'connection',
  'content-id',
  'content-length',
  'content-transfer-encoding',
  'content-type',
  'cookie',
  'date',
  'dkim-signature',
  'from',
  'host',
  'in-reply-to',
  'keep-alive',
  'message-id',
  'mime-version',
  'proxy-authorization',
  'received',
  'references',
  'reply-to',
  'return-path',
  'sender',
  'set-cookie',
  'subject',
  'te',
  'to',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

const HEADER_NAME_PATTERN = /^[!-9;-~]+$/
const MAX_HEADER_COUNT = 50
const MAX_HEADER_NAME_LENGTH = 76
const MAX_HEADER_VALUE_LENGTH = 4096

function hasUnsafeControlCharacters(value: string): boolean {
  return UNSAFE_CONTROL_CHARACTERS.test(value)
}

const UnsafeControlFreeString = (field: string, maxLength?: number) => {
  let schema = z
    .string()
    .refine(
      (value) => !hasUnsafeControlCharacters(value),
      `${field} must not contain control characters`,
    )
  if (maxLength !== undefined) {
    schema = schema.max(maxLength, `${field} must be at most ${maxLength} characters`)
  }
  return schema
}

export const EmailAddressSchema = z.object({
  address: z
    .string()
    .refine(
      (value) => !hasUnsafeControlCharacters(value),
      'Address must not contain control characters',
    )
    .trim()
    .min(1, 'Address is required')
    .email('Address must be a valid email address')
    .refine(
      (value) => !hasUnsafeControlCharacters(value) && !/\s/.test(value),
      'Address must not contain whitespace or control characters',
    ),
  name: UnsafeControlFreeString('Display name', 256)
    .refine((value) => value.trim().length > 0, 'Display name must not be empty')
    .refine((value) => !/[<>]/.test(value), 'Display name must not contain angle brackets')
    .optional(),
})

export const AttachmentSchema = z.object({
  filename: z
    .string()
    .min(1, 'Attachment filename is required')
    .max(255, 'Attachment filename is too long')
    .refine(
      (value) => !hasUnsafeControlCharacters(value),
      'Attachment filename must not contain control characters',
    )
    .refine(
      (value) => !value.includes('/') && !value.includes('\\'),
      'Attachment filename must not contain path separators',
    ),
  contentType: z
    .string()
    .min(1, 'Attachment content type is required')
    .max(255, 'Attachment content type is too long')
    .refine(
      (value) => !hasUnsafeControlCharacters(value) && /^[\x20-\x7e]+$/.test(value),
      'Attachment content type must be printable ASCII',
    ),
  content: z
    .string()
    .min(1, 'Attachment content is required')
    .refine((value) => !value.includes('\u0000'), 'Attachment content must not contain NUL')
    .refine(
      (value) => /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value),
      'Attachment content must be valid base64',
    ),
  contentId: z
    .string()
    .min(1, 'Attachment contentId must not be empty')
    .max(256, 'Attachment contentId is too long')
    .refine(
      (value) => !hasUnsafeControlCharacters(value) && !/[\s<>]/.test(value),
      'Attachment contentId must not contain whitespace, angle brackets, or control characters',
    )
    .optional(),
})

export const EmailStatusSchema = z.enum([
  'queued',
  'sent',
  'delivered',
  'bounced',
  'complained',
  'failed',
])

export const SendEmailInputSchema = z
  .object({
    from: EmailAddressSchema,
    to: z.array(EmailAddressSchema).min(1, 'At least one recipient is required'),
    cc: z.array(EmailAddressSchema).optional(),
    bcc: z.array(EmailAddressSchema).optional(),
    replyTo: EmailAddressSchema.optional(),
    subject: z
      .string()
      .min(1, 'Subject is required')
      .max(998, 'Subject must be at most 998 characters')
      .refine(
        (value) => !hasUnsafeControlCharacters(value),
        'Subject must not contain CR, LF, or control characters',
      ),
    text: z.string().optional(),
    html: z.string().optional(),
    headers: z.record(z.string(), z.string()).optional(),
    attachments: z.array(AttachmentSchema).optional(),
    tags: z
      .array(
        z
          .string()
          .min(1, 'Tag must not be empty')
          .max(256, 'Tag must be at most 256 characters')
          .refine(
            (value) => !hasUnsafeControlCharacters(value),
            'Tag must not contain control characters',
          ),
      )
      .max(50, 'At most 50 tags are allowed')
      .optional(),
  })
  .superRefine((input, ctx) => {
    if (!input.headers) return
    const entries = Object.entries(input.headers)
    if (entries.length > MAX_HEADER_COUNT) {
      ctx.addIssue({
        code: 'custom',
        path: ['headers'],
        message: `At most ${MAX_HEADER_COUNT} custom headers are allowed`,
      })
    }
    for (const [name, value] of entries) {
      const lowerName = name.toLowerCase()
      if (
        name.length === 0 ||
        name.length > MAX_HEADER_NAME_LENGTH ||
        !HEADER_NAME_PATTERN.test(name)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['headers', name],
          message: 'Header name must be a valid RFC 5322 field name',
        })
      } else if (RESERVED_HEADER_NAMES.has(lowerName) || lowerName.startsWith('content-')) {
        ctx.addIssue({
          code: 'custom',
          path: ['headers', name],
          message: 'Header name is reserved and cannot be supplied by callers',
        })
      }
      if (value.length > MAX_HEADER_VALUE_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: ['headers', name],
          message: `Header value must be at most ${MAX_HEADER_VALUE_LENGTH} characters`,
        })
      }
      if (hasUnsafeControlCharacters(value)) {
        ctx.addIssue({
          code: 'custom',
          path: ['headers', name],
          message: 'Header value must not contain CR, LF, or control characters',
        })
      }
    }
  })

export const SendEmailResultSchema = z.object({
  id: z.string().min(1),
  status: EmailStatusSchema,
  createdAt: z.string().datetime(),
})

export const EmailRecordSchema = SendEmailResultSchema.extend({
  updatedAt: z.string().datetime(),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
    })
    .optional(),
})

export const ErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
})

export type EmailAddress = z.infer<typeof EmailAddressSchema>
export type Attachment = z.infer<typeof AttachmentSchema>
export type EmailStatus = z.infer<typeof EmailStatusSchema>
export type SendEmailInput = z.infer<typeof SendEmailInputSchema>
export type SendEmailResult = z.infer<typeof SendEmailResultSchema>
export type EmailRecord = z.infer<typeof EmailRecordSchema>

export interface SendEmailOptions {
  signal?: AbortSignal
}

export type SendEmailOptionsInput = SendEmailOptions | AbortSignal
