# SMTP Provider

Send emails through any SMTP server. Implements the [email capability](../../README.md).

## Configuration

| Variable           | Required | Description                                                    |
| ------------------ | -------- | -------------------------------------------------------------- |
| `SMTP_HOST`        | yes      | SMTP server hostname                                           |
| `SMTP_PORT`        | no       | SMTP server port (1-65535, default `587`)                      |
| `SMTP_USER`        | yes      | SMTP username                                                  |
| `SMTP_PASSWORD`    | yes      | SMTP password                                                  |
| `SMTP_SECURE`      | no       | Use implicit TLS on connect (default `false`)                  |
| `SMTP_REQUIRE_TLS` | no       | Require STARTTLS when not using implicit TLS (default `false`) |
| `PORT`             | no       | HTTP port (default `8787`)                                     |

Attachment `content` is base64-encoded for both the direct service and HTTP API.
The SMTP transport passes `encoding: 'base64'` to Nodemailer so the bytes arrive
unchanged (text and binary) instead of being base64-encoded twice.

Boolean SMTP variables accept `true`/`false`, `1`/`0`, `yes`/`no`, and `on`/`off`
(case-insensitive); any other value is rejected. `SMTP_PORT` must be an integer between
1 and 65535. `SMTP_SECURE` enables implicit TLS; use `SMTP_REQUIRE_TLS=true` to require
STARTTLS on non-implicit-TLS connections. Direct `createEmailService()` config objects
are validated with the same schema at construction and report errors with `SMTP_*`
names. Direct `sendEmail()` validates `SendEmailInput` with the exported
`SendEmailInputSchema` before calling the transport.

## Field mapping and unsupported fields

`from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `text`, `html`, `headers`, and
attachments (`filename`, `contentType`, base64 `content`, `contentId` → `cid`) are
mapped to the Nodemailer message. `tags` are accepted by the shared input schema but
are not mapped to SMTP messages because SMTP has no standard tag header.

## Errors and exports

Invalid input throws `EmailError` with code `invalid_request` before the transport is
called. Invalid provider responses (missing/blank `messageId`) throw `EmailError` with
code `provider_invalid_response`. Authentication and permanent SMTP rejections use
`provider_rejected` (with `providerStatus` when available), temporary 4xx/network
failures use `provider_unavailable`, and other failures use `provider_error`. Error
messages do not echo upstream server bodies.

The package entry point exports `EmailError`, `isEmailError`, `EmailErrorCode`,
validation schemas (`SendEmailInputSchema`, `EmailAddressSchema`, `AttachmentSchema`,
`SmtpConfigSchema`), their inferred types, and typed transports for in-process use.

## Local development

Start a fake SMTP server:

```bash
docker compose up -d
```
