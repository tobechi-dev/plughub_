import * as canonical from '@plughub_/email'
import * as canonicalProvider from '@plughub_/email/provider'
import { describe, expect, it } from 'vitest'
import * as provider from '../src/index.js'

describe('SMTP provider compatibility surface', () => {
  it('re-exports canonical error identity and schemas without copies', () => {
    expect(provider.EmailError).toBe(canonical.EmailError)
    expect(provider.isEmailError).toBe(canonical.isEmailError)
    expect(provider.SendEmailInputSchema).toBe(canonical.SendEmailInputSchema)
    expect(provider.EmailRecordSchema).toBe(canonical.EmailRecordSchema)
    expect(provider.createInMemoryStore).toBe(canonical.createInMemoryStore)
    expect(provider.createAdapter).toBe(canonicalProvider.createAdapter)
    expect(provider.formatAddress).toBe(canonicalProvider.formatAddress)
  })

  it('returns a canonical service and canonical configuration errors', async () => {
    const service = provider.createEmailService({
      host: 'localhost',
      port: 587,
      user: 'user',
      password: 'placeholder',
    })
    expect(typeof service.sendEmail).toBe('function')
    expect(typeof service.getEmailStatus).toBe('function')

    const error = (() => {
      try {
        provider.createEmailService({ host: '', port: 0, user: '', password: '' })
        return undefined
      } catch (caught) {
        return caught
      }
    })()
    expect(error).toBeInstanceOf(canonical.EmailError)
    expect(canonical.isEmailError(error)).toBe(true)
    expect(provider.isEmailError(error)).toBe(true)
    expect((error as canonical.EmailError).code).toBe('configuration_error')
  })

  it('keeps compatibility exports and removes createServer/HTTP helpers', () => {
    const expectedExports = [
      'AttachmentSchema',
      'DEFAULT_RETRY_BASE_DELAY_MS',
      'DEFAULT_SMTP_MAX_RETRIES',
      'DEFAULT_STORE_MAX_ENTRIES',
      'DEFAULT_STORE_TTL_MS',
      'DEFAULT_TIMEOUT_MS',
      'EmailAddressSchema',
      'EmailError',
      'EmailRecordSchema',
      'EmailStatusSchema',
      'ErrorSchema',
      'SendEmailInputSchema',
      'SendEmailResultSchema',
      'SmtpConfigSchema',
      'createAdapter',
      'createEmailService',
      'createInMemoryStore',
      'createNodemailerTransport',
      'formatAddress',
      'isEmailError',
      'loadConfig',
      'resolveSmtpConfig',
    ]
    for (const name of expectedExports) {
      expect(name in provider, `missing compatibility export ${name}`).toBe(true)
    }
    expect('createServer' in provider).toBe(false)
    expect('isRetryableHttpStatus' in provider).toBe(false)
    expect('parseRetryAfter' in provider).toBe(false)
  })
})
