# Resend Provider

Send emails through the Resend API. Implements the [email capability](../../README.md).

## Configuration

| Variable         | Required | Description                |
| ---------------- | -------- | -------------------------- |
| `RESEND_API_KEY` | yes      | Resend API key             |
| `PORT`           | no       | HTTP port (default `8787`) |

`loadConfig()` and the direct `createEmailService()` factory validate configuration
with the same schema: the API key is trimmed, must be non-empty, and must not contain
whitespace or control characters. Configuration errors name the `RESEND_API_KEY`
environment variable. The direct factory validates at construction rather than at
first send.

## Direct service and field mapping

```ts
import { createEmailService } from '@plughub_/provider-email-resend'

const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
await email.sendEmail({
  from: { address: 'from@example.com' },
  to: [{ address: 'to@example.com' }],
  subject: 'Hello',
})
```

`createEmailService()` validates config at construction and `sendEmail()` validates
`SendEmailInput` with the same exported schema used by the HTTP server before calling
the transport. Every schema field is mapped to the Resend API:

- `from`, `to`, `cc`, `bcc`, `replyTo` → `from`, `to`, `cc`, `bcc`, `reply_to`
- `subject`, `text`, `html`, `headers` → the matching Resend payload fields
- `tags` → `[{ name: 'tag', value: tag }]`
- attachment `filename`, `content`, `contentType`, `contentId` → `filename`, `content`,
  `content_type`, `content_id`

`content` is base64-encoded, as required by the Resend API and the shared schema.
Addresses with display names are quoted and escaped per RFC 5322.

## Errors and exports

Invalid input throws `EmailError` with code `invalid_request` before the transport is
called. Malformed or non-conforming provider responses (invalid JSON, missing or
non-string/blank id) throw `EmailError` with code `provider_invalid_response`.
Permanent 4xx provider responses use `provider_rejected`; `408`, `429`, 5xx, and
network failures use `provider_unavailable`. Errors expose `providerStatus` when
available and never include upstream response bodies.

The package entry point exports `EmailError`, `isEmailError`, `EmailErrorCode`,
validation schemas (`SendEmailInputSchema`, `EmailAddressSchema`, `AttachmentSchema`,
`ResendConfigSchema`), their inferred types, and typed transports for in-process use.

## Local development

```bash
docker compose up -d
```
