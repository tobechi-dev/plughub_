# SMTP Provider

Send emails through any SMTP server. Implements the [email capability](../../README.md).

## Configuration

| Variable                   | Required | Description                                                                             |
| -------------------------- | -------- | --------------------------------------------------------------------------------------- |
| `SMTP_HOST`                | yes      | SMTP server hostname                                                                    |
| `SMTP_PORT`                | no       | SMTP server port (1–65535, default `587`)                                               |
| `SMTP_USER`                | yes      | SMTP username                                                                           |
| `SMTP_PASSWORD`            | yes      | SMTP password                                                                           |
| `SMTP_SECURE`              | no       | Use implicit TLS on connect (default `false`)                                           |
| `SMTP_REQUIRE_TLS`         | no       | Require STARTTLS when not using implicit TLS (default `false`)                          |
| `SMTP_TIMEOUT_MS`          | no       | Connection, greeting, socket, and per-attempt timeout in ms (1–300000, default `10000`) |
| `SMTP_MAX_RETRIES`         | no       | Maximum retry attempts for transient failures (0–5, default `0`)                        |
| `SMTP_RETRY_BASE_DELAY_MS` | no       | Base retry backoff in ms (0–60000, default `200`)                                       |
| `PORT`                     | no       | HTTP port (default `8787`)                                                              |

Attachment `content` is base64-encoded for both the direct service and HTTP API.
The SMTP transport passes `encoding: 'base64'` to Nodemailer so the bytes arrive
unchanged (text and binary) instead of being base64-encoded twice.

Boolean SMTP variables accept `true`/`false`, `1`/`0`, `yes`/`no`, and `on`/`off`
(case-insensitive); any other value is rejected. `SMTP_PORT` must be an integer between
1 and 65535. `SMTP_SECURE` enables implicit TLS; use `SMTP_REQUIRE_TLS=true` to require
STARTTLS on non-implicit-TLS connections. Timeout and retry variables must be integers
within their documented bounds. Direct `createEmailService()` config objects are
validated with the same schema at construction and report errors with `SMTP_*` names.
Direct `sendEmail()` validates `SendEmailInput` with the exported
`SendEmailInputSchema` before calling the transport.

## Field mapping and unsupported fields

`from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `text`, `html`, `headers`, and
attachments (`filename`, `contentType`, base64 `content`, `contentId` → `cid`) are
mapped to the Nodemailer message. `tags` are accepted by the shared input schema but
are not mapped to SMTP messages because SMTP has no standard tag header.

## Status records and stores

`sendEmail()` records `status: 'sent'` only after the SMTP server accepts the message.
The provider does not implement delivered/bounced/complained transitions or emit email
lifecycle events; `getEmailStatus()` returns the stored record unchanged, and the
AsyncAPI event contract is future/non-normative.

`createEmailService(config, { store, now })` accepts an injectable `EmailStore` and
clock. The default `createInMemoryStore()` is bounded and TTL-aware: up to 1000 records,
24-hour TTL, oldest-first eviction, with `size()` and `prune()` helpers. It is
process-local: records are lost on restart, and another service instance or process
cannot see them unless you pass the same `store`. The HTTP server (`src/main.ts`) uses
its own default in-memory store, so `GET /emails/{id}` returns `404` for unknown,
expired, evicted, or other-instance records.

## Timeouts, retries, and cancellation

- `timeoutMs` (default `10000`) is passed to Nodemailer as `connectionTimeout`,
  `greetingTimeout`, and `socketTimeout`, and also bounds each send attempt. On
  timeout, the transporter is closed and `EmailError` is thrown with code
  `provider_timeout` (`retryable: true`). `timeoutMs` bounds each attempt; retries can
  extend the total wall-clock duration of `sendEmail`, so there is no fixed total
  deadline.
- `sendEmail(input, { signal })` and the shorthand `sendEmail(input, signal)` accept
  an `AbortSignal`. Pre-aborted requests fail with code `aborted` before sending;
  aborting in flight closes the transporter and cancels retry backoff.
- SMTP retries are disabled by default (`maxRetries: 0`) because SMTP has no standard
  idempotency key and retrying after an uncertain delivery can duplicate sends. When
  enabled (up to 5), only transient SMTP/network failures (`4xx` responses, connection
  errors, and timeouts) are retried with exponential backoff and jitter. Authentication
  and permanent `5xx` rejections are never retried. SMTP has no standard `Retry-After`
  semantics.

## Errors and exports

Configuration errors at construction use code `configuration_error`. Invalid input
throws `EmailError` with code `invalid_request` before the transport is called.
Invalid provider responses (missing/blank `messageId`) throw `provider_invalid_response`.
Authentication and permanent SMTP rejections use `provider_rejected` (with
`providerStatus` when available), temporary `4xx`/network failures use
`provider_unavailable`, timeouts use `provider_timeout`, cancellation uses `aborted`,
and other failures use `provider_error`. Errors expose `retryable` and never echo
upstream server bodies.

The HTTP server maps errors to stable client responses without echoing provider
diagnostics: `400` for invalid JSON/input, `408` for aborted requests, `502` for
`provider_rejected`/`provider_unavailable`, `504` for `provider_timeout`, and `500`
for other provider failures. Server-side logs contain only the error code and
provider status.

The package entry point exports `EmailError`, `isEmailError`, `EmailErrorCode`,
config and validation schemas (`SmtpConfigSchema`, `SendEmailInputSchema`,
`EmailAddressSchema`, `AttachmentSchema`), their inferred types, timeout/retry
defaults (`DEFAULT_TIMEOUT_MS`, `DEFAULT_SMTP_MAX_RETRIES`,
`DEFAULT_RETRY_BASE_DELAY_MS`), store APIs (`createInMemoryStore`, `EmailStore`,
`EmailServiceOptions`, `InMemoryStoreOptions`, `DEFAULT_STORE_MAX_ENTRIES`,
`DEFAULT_STORE_TTL_MS`), and adapter/transport APIs (`createAdapter`,
`createNodemailerTransport`) for in-process use.

## Local development

Start a fake SMTP server:

```bash
docker compose up -d
```
