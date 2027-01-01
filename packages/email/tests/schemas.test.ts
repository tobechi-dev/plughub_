import { describe, expect, it } from 'vitest'
import {
  AttachmentSchema,
  EmailAddressSchema,
  EmailRecordSchema,
  EmailStatusSchema,
  ErrorSchema,
  SendEmailInputSchema,
  SendEmailResultSchema,
} from '../src/index.js'

const base64Hello = Buffer.from('hello attachment').toString('base64')

const validInput = {
  from: { address: 'from@example.com', name: 'Sender' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
  text: 'Hello world',
}

describe('email schemas', () => {
  it('validates addresses and display names', () => {
    expect(EmailAddressSchema.safeParse({ address: ' user@example.com ' }).success).toBe(true)
    expect(EmailAddressSchema.parse({ address: ' user@example.com ' }).address).toBe(
      'user@example.com',
    )
    expect(
      EmailAddressSchema.safeParse({ address: 'user@example.com', name: 'Name' }).success,
    ).toBe(true)
    expect(EmailAddressSchema.safeParse({ address: 'not-an-email' }).success).toBe(false)
    expect(EmailAddressSchema.safeParse({ address: '' }).success).toBe(false)
    expect(EmailAddressSchema.safeParse({ address: 'user@example.com', name: '' }).success).toBe(
      false,
    )
    expect(EmailAddressSchema.safeParse({ address: 'user@example.com', name: '   ' }).success).toBe(
      false,
    )
    expect(
      EmailAddressSchema.safeParse({ address: 'user@example.com', name: 'X <a@example.com>' })
        .success,
    ).toBe(false)
    expect(
      EmailAddressSchema.safeParse({ address: 'user@example.com\r\n', name: 'Name' }).success,
    ).toBe(false)
    expect(
      EmailAddressSchema.safeParse({
        address: 'user@example.com\r\nBcc: injected@example.com',
      }).success,
    ).toBe(false)
    expect(
      EmailAddressSchema.safeParse({ address: 'user@example.com', name: 'X\r\nInjected: yes' })
        .success,
    ).toBe(false)
    expect(
      EmailAddressSchema.safeParse({ address: 'user@example.com', name: 'a'.repeat(257) }).success,
    ).toBe(false)
  })

  it('validates subject rules and lengths', () => {
    expect(
      SendEmailInputSchema.safeParse({ ...validInput, subject: 'a'.repeat(998) }).success,
    ).toBe(true)
    expect(
      SendEmailInputSchema.safeParse({ ...validInput, subject: 'a'.repeat(999) }).success,
    ).toBe(false)
    expect(SendEmailInputSchema.safeParse({ ...validInput, subject: '' }).success).toBe(false)
    expect(
      SendEmailInputSchema.safeParse({ ...validInput, subject: 'Hello\r\nBcc: x@example.com' })
        .success,
    ).toBe(false)
    expect(SendEmailInputSchema.safeParse({ ...validInput, subject: 'Hello\u0000' }).success).toBe(
      false,
    )
  })

  it('validates recipients, optional fields, headers, and tags', () => {
    expect(SendEmailInputSchema.safeParse({ ...validInput, to: [] }).success).toBe(false)
    expect(
      SendEmailInputSchema.safeParse({ ...validInput, to: [{ address: 'bad@' }] }).success,
    ).toBe(false)
    expect(
      SendEmailInputSchema.safeParse({
        ...validInput,
        cc: [{ address: 'cc@example.com' }],
        bcc: [{ address: 'bcc@example.com', name: 'Hidden' }],
        replyTo: { address: 'reply@example.com' },
        html: '<p>Hello</p>',
        headers: { 'X-Trace': 'trace-123' },
        tags: ['welcome', 'transactional'],
      }).success,
    ).toBe(true)

    for (const headers of [
      { 'X Bad': 'value' },
      { ['' as string]: 'value' },
      { ['X'.repeat(77)]: 'value' },
      { Bcc: 'x@example.com' },
      { 'Content-Type': 'text/html' },
      { 'X-Trace': 'ok\r\nBcc: x@example.com' },
      { 'X-Long': 'a'.repeat(4097) },
      Object.fromEntries(Array.from({ length: 51 }, (_, index) => [`X-H-${index}`, 'ok'])),
    ]) {
      expect(SendEmailInputSchema.safeParse({ ...validInput, headers }).success).toBe(false)
    }

    expect(SendEmailInputSchema.safeParse({ ...validInput, tags: ['a'.repeat(257)] }).success).toBe(
      false,
    )
    expect(
      SendEmailInputSchema.safeParse({
        ...validInput,
        tags: Array.from({ length: 51 }, (_, index) => `tag-${index}`),
      }).success,
    ).toBe(false)
  })

  it('validates attachments and base64 content', () => {
    expect(
      AttachmentSchema.safeParse({
        filename: 'note.txt',
        contentType: 'text/plain',
        content: base64Hello,
        contentId: 'cid-note',
      }).success,
    ).toBe(true)

    for (const attachment of [
      { filename: '', contentType: 'text/plain', content: base64Hello },
      { filename: '../a.txt', contentType: 'text/plain', content: base64Hello },
      { filename: 'a\\b.txt', contentType: 'text/plain', content: base64Hello },
      { filename: 'a\r\nb.txt', contentType: 'text/plain', content: base64Hello },
      { filename: 'a.txt', contentType: 'text/plain\r\nX: y', content: base64Hello },
      { filename: 'a.txt', contentType: 'text/plain', content: 'not base64!' },
      { filename: 'a.txt', contentType: 'text/plain', content: '' },
      {
        filename: 'a.txt',
        contentType: 'text/plain',
        content: base64Hello,
        contentId: '<cid>',
      },
      {
        filename: 'a.txt',
        contentType: 'text/plain',
        content: base64Hello,
        contentId: 'bad cid',
      },
    ]) {
      expect(AttachmentSchema.safeParse(attachment).success).toBe(false)
    }
  })

  it('validates result, record, status, and error schemas', () => {
    expect(EmailStatusSchema.options).toEqual([
      'queued',
      'sent',
      'delivered',
      'bounced',
      'complained',
      'failed',
    ])
    expect(
      SendEmailResultSchema.safeParse({
        id: 'msg-1',
        status: 'sent',
        createdAt: '2026-01-01T00:00:00.000Z',
      }).success,
    ).toBe(true)
    expect(
      SendEmailResultSchema.safeParse({ id: '', status: 'sent', createdAt: 'not-a-date' }).success,
    ).toBe(false)
    expect(
      EmailRecordSchema.safeParse({
        id: 'msg-1',
        status: 'sent',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        error: { code: 'provider_error', message: 'Failed' },
      }).success,
    ).toBe(true)
    expect(
      ErrorSchema.safeParse({ error: { code: 'invalid_request', message: 'Bad' } }).success,
    ).toBe(true)
    expect(ErrorSchema.safeParse({ error: { code: 'invalid_request' } }).success).toBe(false)
  })
})
