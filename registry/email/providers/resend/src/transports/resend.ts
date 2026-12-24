import { type ResendConfig, resolveResendConfig } from '../config.js'
import { EmailError } from '../errors.js'
import type { OutgoingMail, Transport } from '../transport.js'

const RESEND_API_URL = 'https://api.resend.com/emails'

export function createResendTransport(config: ResendConfig): Transport {
  const resolved = resolveResendConfig(config)
  return {
    async send(mail: OutgoingMail): Promise<{ id: string }> {
      const payload = buildResendPayload(mail)

      let response: Response
      try {
        response = await fetch(RESEND_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resolved.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        })
      } catch (error) {
        throw new EmailError('Resend request failed due to a network error', {
          code: 'provider_unavailable',
          cause: error,
        })
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        const code =
          response.status >= 400 &&
          response.status < 500 &&
          response.status !== 408 &&
          response.status !== 429
            ? 'provider_rejected'
            : 'provider_unavailable'
        throw new EmailError(`Resend API request failed with status ${response.status}`, {
          code,
          providerStatus: response.status,
        })
      }

      let rawBody: string
      try {
        rawBody = await response.text()
      } catch (error) {
        throw new EmailError('Resend returned an unreadable response', {
          code: 'provider_invalid_response',
          cause: error,
        })
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(rawBody)
      } catch (error) {
        throw new EmailError('Resend returned an invalid JSON response', {
          code: 'provider_invalid_response',
          cause: error,
        })
      }

      const id =
        typeof parsed === 'object' &&
        parsed !== null &&
        typeof (parsed as { id?: unknown }).id === 'string'
          ? (parsed as { id: string }).id
          : undefined
      if (id === undefined || id.trim() === '') {
        throw new EmailError('Resend returned an invalid message id', {
          code: 'provider_invalid_response',
        })
      }
      return { id: id.trim() }
    },
  }
}

function buildResendPayload(mail: OutgoingMail): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    from: mail.from,
    to: mail.to,
    cc: mail.cc,
    bcc: mail.bcc,
    reply_to: mail.replyTo,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    headers: mail.headers,
  }

  if (mail.tags && mail.tags.length > 0) {
    payload.tags = mail.tags.map((tag) => ({ name: 'tag', value: tag }))
  }

  if (mail.attachments && mail.attachments.length > 0) {
    payload.attachments = mail.attachments.map((attachment) => {
      const mapped: Record<string, string> = {
        filename: attachment.filename,
        content: attachment.content,
      }
      if (attachment.contentType) mapped.content_type = attachment.contentType
      if (attachment.cid) mapped.content_id = attachment.cid
      return mapped
    })
  }

  return payload
}
