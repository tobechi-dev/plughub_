import { randomUUID } from 'node:crypto'
import { EmailError } from '@plughub_/email'
import {
  createRequestSignal,
  type OutgoingMail,
  runWithRetries,
  type Transport,
  type TransportSendOptions,
} from '@plughub_/email/provider'
import { type ResendConfig, type ResolvedResendConfig, resolveResendConfig } from '../config.js'
import { isRetryableHttpStatus, parseRetryAfter } from '../http-retry.js'

const RESEND_API_URL = 'https://api.resend.com/emails'

function raceWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const cleanup = (): void => {
      signal.removeEventListener('abort', onAbort)
    }
    const onAbort = (): void => {
      if (settled) return
      settled = true
      cleanup()
      reject(signal.reason ?? new Error('Aborted'))
    }
    if (signal.aborted) {
      onAbort()
      void promise.catch(() => undefined)
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(value)
      },
      (error: unknown) => {
        if (settled) return
        settled = true
        cleanup()
        reject(error)
      },
    )
  })
}

export function createResendTransport(config: ResendConfig): Transport {
  const resolved = resolveResendConfig(config)
  return {
    async send(mail: OutgoingMail, options: TransportSendOptions = {}): Promise<{ id: string }> {
      const payload = buildResendPayload(mail)
      const idempotencyKey = options.idempotencyKey ?? randomUUID()

      return runWithRetries(async () => sendAttempt(resolved, payload, idempotencyKey, options), {
        maxRetries: resolved.maxRetries,
        retryBaseDelayMs: resolved.retryBaseDelayMs,
        signal: options.signal,
      })
    },
  }
}

async function sendAttempt(
  config: ResolvedResendConfig,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  options: TransportSendOptions,
): Promise<{ id: string }> {
  const requestSignal = createRequestSignal(options.signal, config.timeoutMs)
  try {
    let response: Response
    try {
      response = await raceWithSignal(
        fetch(RESEND_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
          signal: requestSignal.signal,
        }),
        requestSignal.signal,
      )
    } catch (error) {
      if (requestSignal.didTimeout()) {
        throw new EmailError('Resend request timed out', {
          code: 'provider_timeout',
          retryable: true,
          cause: error,
        })
      }
      if (requestSignal.didAbort() || options.signal?.aborted) {
        throw new EmailError('Email request was aborted', {
          code: 'aborted',
          cause: error,
        })
      }
      throw new EmailError('Resend request failed due to a network error', {
        code: 'provider_unavailable',
        retryable: true,
        cause: error,
      })
    }

    if (!response.ok) {
      const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'))
      await response.body?.cancel().catch(() => undefined)
      const retryable = isRetryableHttpStatus(response.status)
      const code =
        !retryable && response.status >= 400 && response.status < 500
          ? 'provider_rejected'
          : 'provider_unavailable'
      throw new EmailError(`Resend API request failed with status ${response.status}`, {
        code,
        retryable,
        providerStatus: response.status,
        retryAfterMs,
      })
    }

    let rawBody: string
    try {
      rawBody = await raceWithSignal(response.text(), requestSignal.signal)
    } catch (error) {
      if (requestSignal.didTimeout()) {
        throw new EmailError('Resend request timed out', {
          code: 'provider_timeout',
          retryable: true,
          cause: error,
        })
      }
      if (requestSignal.didAbort() || options.signal?.aborted) {
        throw new EmailError('Email request was aborted', {
          code: 'aborted',
          cause: error,
        })
      }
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
  } finally {
    requestSignal.cleanup()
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
