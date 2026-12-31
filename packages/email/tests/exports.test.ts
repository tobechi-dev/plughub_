import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as root from '../src/index.js'
import * as provider from '../src/provider.js'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  exports: Record<string, unknown>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  files: string[]
  sideEffects: boolean
  type: string
}

describe('@plughub_/email public surface', () => {
  it('declares only the expected package exports and metadata', () => {
    expect(Object.keys(manifest.exports).sort()).toEqual(['.', './package.json', './provider'])
    expect(manifest.exports['.']).toEqual({
      types: './dist/index.d.ts',
      import: './dist/index.js',
    })
    expect(manifest.exports['./provider']).toEqual({
      types: './dist/provider.d.ts',
      import: './dist/provider.js',
    })
    expect(manifest.exports['./package.json']).toBe('./package.json')
    expect(JSON.stringify(manifest.exports)).not.toContain('*')
    expect(manifest.dependencies).toEqual({ zod: '^4.6.7' })
    expect(manifest.sideEffects).toBe(false)
    expect(manifest.type).toBe('module')
    expect(manifest.files).toEqual(['dist', 'README.md', 'CHANGELOG.md', 'LICENSE'])
  })

  it('exports the required root runtime API and no internals', () => {
    expect(Object.keys(root).sort()).toEqual(
      [
        'AttachmentSchema',
        'DEFAULT_STORE_MAX_ENTRIES',
        'DEFAULT_STORE_TTL_MS',
        'EmailAddressSchema',
        'EmailError',
        'EmailRecordSchema',
        'EmailStatusSchema',
        'ErrorSchema',
        'SendEmailInputSchema',
        'SendEmailResultSchema',
        'createEmailServiceFromTransport',
        'createInMemoryStore',
        'isEmailError',
      ].sort(),
    )

    for (const internal of [
      'resolveEmailStore',
      'computeRetryDelay',
      'sleep',
      'toOutgoingMail',
      'normalizeSendOptions',
      'isRetryableHttpStatus',
      'parseRetryAfter',
      'DEFAULT_MAX_RETRIES',
      'createRequestSignal',
      'runWithRetries',
      'createAdapter',
      'formatAddress',
      'trimmedRequiredString',
      'createEmailApp',
      'createServer',
    ]) {
      expect(root).not.toHaveProperty(internal)
    }
  })

  it('exports the required provider-author runtime API and no internals or duplicate surface', () => {
    expect(Object.keys(provider).sort()).toEqual(
      [
        'DEFAULT_RETRY_BASE_DELAY_MS',
        'DEFAULT_TIMEOUT_MS',
        'MAX_RETRY_DELAY_MS',
        'booleanFromUnknown',
        'boundedInteger',
        'createAdapter',
        'createRequestSignal',
        'formatAddress',
        'formatConfigIssues',
        'omitUndefined',
        'optionalBooleanFromUnknown',
        'runWithRetries',
        'secretRequiredString',
        'trimmedNonWhitespaceString',
        'trimmedRequiredString',
      ].sort(),
    )

    for (const absent of [
      'EmailError',
      'isEmailError',
      'EmailAddressSchema',
      'AttachmentSchema',
      'EmailStatusSchema',
      'SendEmailInputSchema',
      'SendEmailResultSchema',
      'EmailRecordSchema',
      'ErrorSchema',
      'EmailService',
      'createEmailServiceFromTransport',
      'EmailStore',
      'createInMemoryStore',
      'resolveEmailStore',
      'computeRetryDelay',
      'sleep',
      'toOutgoingMail',
      'normalizeSendOptions',
      'isRetryableHttpStatus',
      'parseRetryAfter',
      'DEFAULT_MAX_RETRIES',
      'createEmailApp',
      'createServer',
    ]) {
      expect(provider).not.toHaveProperty(absent)
    }
  })
})
