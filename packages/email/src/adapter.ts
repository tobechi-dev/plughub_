import { EmailError } from './errors.js'
import {
  type EmailAddress,
  EmailAddressSchema,
  type EmailRecord,
  type SendEmailInput,
  SendEmailInputSchema,
  type SendEmailOptions,
  type SendEmailOptionsInput,
  type SendEmailResult,
} from './schemas.js'
import type { EmailStore } from './store.js'
import type { OutgoingMail, Transport } from './transport.js'

export interface EmailAdapter {
  send(input: SendEmailInput, options?: SendEmailOptionsInput): Promise<SendEmailResult>
  getStatus(id: string): Promise<EmailRecord | undefined>
}

export interface AdapterOptions {
  now?: () => Date
}

export function createAdapter(
  transport: Transport,
  store: EmailStore,
  options: AdapterOptions = {},
): EmailAdapter {
  const now = options.now ?? (() => new Date())
  return {
    async send(input, options) {
      const parsed = SendEmailInputSchema.safeParse(input)
      if (!parsed.success) {
        throw invalidInputError('Invalid email input', parsed.error.issues)
      }

      const sendOptions = normalizeSendOptions(options)
      if (sendOptions?.signal?.aborted) {
        throw new EmailError('Email request was aborted', { code: 'aborted' })
      }

      const { id } = await transport.send(toOutgoingMail(parsed.data), sendOptions)
      if (typeof id !== 'string' || id.trim() === '') {
        throw new EmailError('Email provider returned an invalid message id', {
          code: 'provider_invalid_response',
        })
      }

      const timestamp = now().toISOString()
      const record: EmailRecord = {
        id,
        status: 'sent',
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      store.save(record)

      return { id, status: 'sent', createdAt: timestamp }
    },

    async getStatus(id) {
      return store.get(id)
    },
  }
}

function invalidInputError(
  prefix: string,
  errors: readonly { path: readonly PropertyKey[]; message: string }[],
): EmailError {
  const issues = errors.map((issue) => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }))
  const summary = issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')
  return new EmailError(`${prefix}: ${summary}`, {
    code: 'invalid_request',
    issues,
  })
}

export function formatAddress(addr: EmailAddress): string {
  const parsed = EmailAddressSchema.safeParse(addr)
  if (!parsed.success) {
    throw invalidInputError('Invalid email address', parsed.error.issues)
  }
  const { address, name } = parsed.data
  if (!name) return address
  const escaped = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `"${escaped}" <${address}>`
}

function normalizeSendOptions(
  options: SendEmailOptionsInput | undefined,
): SendEmailOptions | undefined {
  if (!options) return undefined
  if (typeof (options as AbortSignal).aborted === 'boolean') {
    return { signal: options as AbortSignal }
  }
  return options as SendEmailOptions
}

function toOutgoingMail(input: SendEmailInput): OutgoingMail {
  return {
    from: formatAddress(input.from),
    to: input.to.map(formatAddress),
    cc: input.cc?.map(formatAddress),
    bcc: input.bcc?.map(formatAddress),
    replyTo: input.replyTo ? formatAddress(input.replyTo) : undefined,
    subject: input.subject,
    text: input.text,
    html: input.html,
    headers: input.headers ? { ...input.headers } : undefined,
    tags: input.tags ? [...input.tags] : undefined,
    attachments: input.attachments?.map((attachment) => ({
      filename: attachment.filename,
      contentType: attachment.contentType,
      content: attachment.content,
      cid: attachment.contentId,
    })),
  }
}
