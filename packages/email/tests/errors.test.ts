import { describe, expect, it } from 'vitest'
import { EmailError, isEmailError } from '../src/index.js'

describe('EmailError', () => {
  it('constructs errors with defaults and preserves typed properties', () => {
    const cause = new Error('root cause')
    const error = new EmailError('Invalid input', {
      code: 'invalid_request',
      issues: [{ path: 'subject', message: 'Subject is required' }],
      cause,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(EmailError)
    expect(error.name).toBe('EmailError')
    expect(error.message).toBe('Invalid input')
    expect(error.code).toBe('invalid_request')
    expect(error.retryable).toBe(false)
    expect(error.providerStatus).toBeUndefined()
    expect(error.retryAfterMs).toBeUndefined()
    expect(error.issues).toEqual([{ path: 'subject', message: 'Subject is required' }])
    expect(error.cause).toBe(cause)
  })

  it('preserves explicit retry metadata and optional cause behavior', () => {
    const error = new EmailError('Provider unavailable', {
      code: 'provider_unavailable',
      retryable: true,
      providerStatus: 503,
      retryAfterMs: 250,
    })

    expect(error.retryable).toBe(true)
    expect(error.providerStatus).toBe(503)
    expect(error.retryAfterMs).toBe(250)
    expect('cause' in error).toBe(false)
  })

  it('recognizes only instances of the canonical class', () => {
    const error = new EmailError('Aborted', { code: 'aborted' })
    expect(isEmailError(error)).toBe(true)

    expect(isEmailError(new Error('Aborted'))).toBe(false)
    expect(isEmailError({ name: 'EmailError', code: 'aborted' })).toBe(false)
    expect(isEmailError(null)).toBe(false)
    expect(isEmailError({ code: 'aborted', message: 'Aborted' })).toBe(false)
  })
})
