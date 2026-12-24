import nodemailer from 'nodemailer'
import { resolveSmtpConfig, type SmtpConfig } from '../config.js'
import { EmailError } from '../errors.js'
import type { OutgoingMail, Transport } from '../transport.js'

export function createNodemailerTransport(config: SmtpConfig): Transport {
  const resolved = resolveSmtpConfig(config)
  return {
    async send(mail: OutgoingMail): Promise<{ id: string }> {
      const transporter = nodemailer.createTransport({
        host: resolved.host,
        port: resolved.port,
        secure: resolved.secure,
        requireTLS: resolved.requireTLS,
        auth: { user: resolved.user, pass: resolved.password },
      })

      try {
        return await sendWithTransporter(transporter, mail)
      } finally {
        try {
          transporter.close()
        } catch {
          // Closing an already-closed transporter is harmless.
        }
      }
    },
  }
}

async function sendWithTransporter(
  transporter: ReturnType<typeof nodemailer.createTransport>,
  mail: OutgoingMail,
): Promise<{ id: string }> {
  try {
    const info = await transporter.sendMail(buildMessage(mail))
    const messageId = typeof info.messageId === 'string' ? info.messageId.trim() : ''
    if (messageId.length === 0) {
      throw new EmailError('SMTP server returned an invalid message id', {
        code: 'provider_invalid_response',
      })
    }
    return { id: messageId }
  } catch (error) {
    throw classifySmtpError(error)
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
      cause,
    })
  }

  if (responseCode !== undefined && responseCode >= 400 && responseCode < 500) {
    return new EmailError('SMTP server temporarily rejected the message', {
      code: 'provider_unavailable',
      providerStatus: responseCode,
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
      cause,
    })
  }

  return new EmailError('SMTP request failed', {
    code: 'provider_error',
    cause,
  })
}
