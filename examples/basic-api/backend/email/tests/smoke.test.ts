import { describe, expect, it } from 'vitest'
import { createEmailService, EmailError, SendEmailInputSchema } from '../src/index.js'

describe('generated email provider (resend)', () => {
  it('validates email input before sending', () => {
    const valid = {
      from: { address: 'sender@example.com' },
      to: [{ address: 'recipient@example.com' }],
      subject: 'Hello',
      text: 'Hello from the generated provider.',
    }
    expect(SendEmailInputSchema.safeParse(valid).success).toBe(true)
    expect(
      SendEmailInputSchema.safeParse({
        ...valid,
        subject: 'Hello\r\nBcc: injected@example.com',
      }).success,
    ).toBe(false)
  })

  it('rejects invalid configuration at construction', () => {
    expect(() => createEmailService({ apiKey: '' })).toThrow(EmailError)
  })
})
