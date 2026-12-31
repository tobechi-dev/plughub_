import { EmailError } from '@plughub_/email'
import {
  createRequestSignal,
  type OutgoingMail,
  runWithRetries,
  type Transport,
  type TransportSendOptions,
} from '@plughub_/email/provider'
import nodemailer from 'nodemailer'
import { type ResolvedSmtpConfig, resolveSmtpConfig, type SmtpConfig } from '../config.js'

export function createNodemailerTransport(config: SmtpConfig): Transport {
  const resolved = resolveSmtpConfig(config)
  return {
    async send(mail: OutgoingMail, options: TransportSendOptions = {}): Promise<{ id: string }> {
      return runWithRetries(() => sendAttempt(resolved, mail, options), {
        maxRetries: resolved.maxRetries,
        retryBaseDelayMs: resolved.retryBaseDelayMs,
        signal: options.signal,
      })
    },
  }
}

async function sendAttempt(
  config: ResolvedSmtpConfig,
  mail: OutgoingMail,
  options: TransportSendOptions,
): Promise<{ id: string }> {
  let requestSignal: ReturnType<typeof createRequestSignal> | undefined
  let transporter: ReturnType<typeof nodemailer.createTransport> | undefined

  try {
    requestSignal = createRequestSignal(options.signal, config.timeoutMs)
    const activeRequestSignal = requestSignal
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      requireTLS: config.requireTLS,
      connectionTimeout: config.timeoutMs,
      greetingTimeout: config.timeoutMs,
      socketTimeout: config.timeoutMs,
      auth: { user: config.user, pass: config.password },
    })
    const activeTransporter = transporter

    return await new Promise<{ id: string }>((resolve, reject) => {
      let settled = false
      const cleanup = (): void => {
        activeRequestSignal.signal.removeEventListener('abort', onAbort)
      }
      const finish = (handler: () => void): void => {
        if (settled) return
        settled = true
        cleanup()
        handler()
      }
      const onAbort = (): void => {
        try {
          activeTransporter.close()
        } catch {
          // Closing an already-closed transporter is harmless.
        }
        if (activeRequestSignal.didTimeout()) {
          finish(() =>
            reject(
              new EmailError('SMTP request timed out', {
                code: 'provider_timeout',
                retryable: true,
              }),
            ),
          )
        } else {
          finish(() => reject(new EmailError('Email request was aborted', { code: 'aborted' })))
        }
      }

      if (activeRequestSignal.signal.aborted) {
        onAbort()
        return
      }
      activeRequestSignal.signal.addEventListener('abort', onAbort, { once: true })

      try {
        activeTransporter.sendMail(buildMessage(mail)).then(
          (info) => {
            const messageId = typeof info.messageId === 'string' ? info.messageId.trim() : ''
            if (messageId.length === 0) {
              finish(() =>
                reject(
                  new EmailError('SMTP server returned an invalid message id', {
                    code: 'provider_invalid_response',
                  }),
                ),
              )
              return
            }
            finish(() => resolve({ id: messageId }))
          },
          (error: unknown) => {
            finish(() => reject(classifySmtpError(error)))
          },
        )
      } catch (error) {
        finish(() => reject(classifySmtpError(error)))
      }
    })
  } catch (error) {
    throw classifySmtpError(error)
  } finally {
    requestSignal?.cleanup()
    if (transporter !== undefined) {
      try {
        transporter.close()
      } catch {
        // Ignore cleanup failures.
      }
    }
  }
}

function buildMessage(mail: OutgoingMail): Record<string, unknown> {
  return {
    from: mail.from,
    to: mail.to.join(', '),
    cc: mail.cc?.join(', '),
    bcc: mail.bcc?.join(', '),
    replyTo: mail.replyTo,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    headers: mail.headers,
    attachments: mail.attachments?.map((attachment) => ({
      filename: attachment.filename,
      contentType: attachment.contentType,
      content: attachment.content,
      encoding: 'base64',
      ...(attachment.cid ? { cid: attachment.cid } : {}),
    })),
  }
}

function classifySmtpError(error: unknown): EmailError {
  if (error instanceof EmailError) return error
  const errorLike = error as {
    code?: unknown
    responseCode?: unknown
    command?: unknown
  }
  const code = typeof errorLike?.code === 'string' ? errorLike.code : ''
  const responseCode =
    typeof errorLike?.responseCode === 'number' ? errorLike.responseCode : undefined
  const cause = error

  if (
    responseCode === 530 ||
    responseCode === 535 ||
    code === 'EAUTH' ||
    code === 'EAUTHENTICATION'
  ) {
    return new EmailError('SMTP authentication failed', {
      code: 'provider_rejected',
      providerStatus: responseCode,
      retryable: false,
      cause,
    })
  }

  if (responseCode !== undefined && responseCode >= 500 && responseCode < 600) {
    const message =
      typeof errorLike.command === 'string' && errorLike.command.toUpperCase() === 'RCPT TO'
        ? 'SMTP server rejected one or more recipients'
        : 'SMTP server rejected the message'
    return new EmailError(message, {
      code: 'provider_rejected',
      providerStatus: responseCode,
      retryable: false,
      cause,
    })
  }

  if (responseCode !== undefined && responseCode >= 400 && responseCode < 500) {
    return new EmailError('SMTP server temporarily rejected the message', {
      code: 'provider_unavailable',
      providerStatus: responseCode,
      retryable: true,
      cause,
    })
  }

  if (code === 'ETIMEDOUT' || code === 'ETIMEOUT') {
    return new EmailError('SMTP request timed out', {
      code: 'provider_timeout',
      retryable: true,
      cause,
    })
  }

  if (
    code === 'ECONNECTION' ||
    code === 'ESOCKET' ||
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ECONNRESET'
  ) {
    return new EmailError('SMTP connection failed', {
      code: 'provider_unavailable',
      retryable: true,
      cause,
    })
  }

  return new EmailError('SMTP request failed', {
    code: 'provider_error',
    retryable: false,
    cause,
  })
}
