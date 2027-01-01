import { EmailError, type EmailService, SendEmailInputSchema } from '@plughub_/email'
import { Hono } from 'hono'

/**
 * Build a Hono app that exposes the email capability routes backed by a
 * canonical {@link EmailService}.
 *
 * This function only creates the app; the caller owns listening, binding,
 * body limits, timeouts, and shutdown. It does not provide authentication,
 * authorization, rate limiting, body-size limits, or a loopback binding
 * default. Do not expose it publicly without separate application or
 * reverse-proxy controls. SEC-02 remains open and is not resolved by this
 * package.
 */
export function createEmailApp(service: EmailService): Hono {
  const app = new Hono()

  app.get('/health', (c) => c.json({ ok: true }))

  app.post('/emails', async (c) => {
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json(
        { error: { code: 'invalid_json', message: 'Request body is not valid JSON' } },
        400,
      )
    }

    const parsed = SendEmailInputSchema.safeParse(body)
    if (!parsed.success) {
      const message = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ')
      return c.json({ error: { code: 'invalid_request', message } }, 400)
    }

    try {
      const result = await service.sendEmail(parsed.data)
      return c.json(result, 202)
    } catch (error) {
      if (error instanceof EmailError && error.code === 'provider_timeout') {
        return c.json(
          {
            error: {
              code: 'provider_timeout',
              message: 'Email provider request timed out',
            },
          },
          504,
        )
      }
      if (error instanceof EmailError && error.code === 'aborted') {
        return c.json({ error: { code: 'aborted', message: 'Email request was aborted' } }, 408)
      }
      if (error instanceof EmailError && error.code === 'invalid_request') {
        return c.json({ error: { code: 'invalid_request', message: 'Invalid email request' } }, 400)
      }
      if (
        error instanceof EmailError &&
        (error.code === 'provider_rejected' || error.code === 'provider_unavailable')
      ) {
        console.error('Email provider request failed', {
          code: error.code,
          providerStatus: error.providerStatus,
        })
        return c.json(
          {
            error: {
              code: error.code,
              message:
                error.code === 'provider_rejected'
                  ? 'Email provider rejected the request'
                  : 'Email provider is temporarily unavailable',
            },
          },
          502,
        )
      }
      console.error('Email provider request failed', {
        code: error instanceof EmailError ? error.code : 'internal_error',
        providerStatus: error instanceof EmailError ? error.providerStatus : undefined,
      })
      return c.json(
        {
          error: {
            code: 'provider_error',
            message: 'Email provider request failed',
          },
        },
        500,
      )
    }
  })

  app.get('/emails/:id', async (c) => {
    const id = c.req.param('id')
    try {
      const record = await service.getEmailStatus(id)
      if (!record) {
        return c.json({ error: { code: 'not_found', message: `No email with id "${id}"` } }, 404)
      }
      return c.json(record, 200)
    } catch (error) {
      console.error('Email status request failed', {
        code: error instanceof EmailError ? error.code : 'internal_error',
      })
      return c.json(
        { error: { code: 'internal_error', message: 'Email status lookup failed' } },
        500,
      )
    }
  })

  return app
}
