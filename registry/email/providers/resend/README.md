# Resend Provider

Send emails through the Resend API. Implements the [email capability](../../README.md).

## Configuration

| Variable                     | Required | Description                                                      |
| ---------------------------- | -------- | ---------------------------------------------------------------- |
| `RESEND_API_KEY`             | yes      | Resend API key                                                   |
| `RESEND_TIMEOUT_MS`          | no       | Per-attempt request timeout in ms (1–300000, default `10000`)    |
| `RESEND_MAX_RETRIES`         | no       | Maximum retry attempts for transient failures (0–5, default `2`) |
| `RESEND_RETRY_BASE_DELAY_MS` | no       | Base retry backoff in ms (0–60000, default `200`)                |

`loadConfig()` and the direct `createEmailService()` factory validate configuration
with the same schema: the API key is trimmed, must be non-empty, and must not contain
whitespace or control characters. Timeout and retry values must be integers within
their documented bounds. Configuration errors name the corresponding `RESEND_*`
environment variable. The direct factory validates at construction rather than at
first send.

The scaffolded HTTP entry point (`src/main.ts`) separately reads `PORT` directly
(default `8787`). `PORT` is not part of the provider configuration schema,
`loadConfig()` ignores it, and importing the npm package never starts an HTTP server.

## Direct service and field mapping

```ts
import { createEmailService } from '@plughub_/provider-email-resend'

const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
const controller = new AbortController()
await email.sendEmail(
  {
    from: { address: 'from@example.com' },
    to: [{ address: 'to@example.com' }],
    subject: 'Hello',
  },
  { signal: controller.signal },
)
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

## Status records and stores

`sendEmail()` records `status: 'sent'` only after Resend accepts the message. The
provider does not implement delivered/bounced/complained transitions or emit email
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

- Each request attempt is aborted after `timeoutMs` (default `10000`) and throws
  `EmailError` with code `provider_timeout` (`retryable: true`). `timeoutMs` bounds
  each attempt; retries and `Retry-After` waits can extend the total wall-clock
  duration of `sendEmail`, so there is no fixed total deadline.
- `sendEmail(input, { signal })` and the shorthand `sendEmail(input, signal)` accept
  an `AbortSignal`. An already-aborted request fails with code `aborted` before
  calling `fetch`; aborting in flight cancels the request and any retry backoff.
- Transient failures — HTTP `408`, `429`, `5xx`, network errors, and request timeouts
  — are retried up to `maxRetries` (default `2`) with exponential backoff and jitter.
  `Retry-After` headers in seconds or HTTP-date form are honored (capped at 5000 ms)
  and exposed as `error.retryAfterMs`.
- Permanent `4xx` responses (`400`, `401`, `403`, `404`, `422`, etc.) are not retried.
- A single `Idempotency-Key` is generated per `sendEmail` call and reused across all
  retry attempts to reduce duplicate sends when a response is lost.

## Errors and exports

Configuration errors at construction use code `configuration_error`. Invalid input
throws `EmailError` with code `invalid_request` before the transport is called.
Malformed or non-conforming provider responses (invalid JSON, missing or
non-string/blank id) throw `provider_invalid_response`. Permanent 4xx provider
responses use `provider_rejected`; `408`, `429`, 5xx, network failures, and timeouts
use `provider_unavailable` / `provider_timeout`; cancellation uses `aborted`. Errors
expose `retryable`, `providerStatus`, and `retryAfterMs` where applicable and never
include upstream response bodies.

The HTTP server maps errors to stable client responses without echoing provider
diagnostics: `400` for invalid JSON/input, `408` for aborted requests, `502` for
`provider_rejected`/`provider_unavailable`, `504` for `provider_timeout`, and `500`
for other provider failures. Server-side logs contain only the error code and
provider status.

The package entry point exports `createEmailService`, `loadConfig`, `EmailError`,
`isEmailError`, `EmailErrorCode`, config and validation schemas
(`ResendConfigSchema`, `SendEmailInputSchema`, `EmailAddressSchema`,
`AttachmentSchema`), their inferred types, timeout/retry defaults
(`DEFAULT_TIMEOUT_MS`, `DEFAULT_MAX_RETRIES`, `DEFAULT_RETRY_BASE_DELAY_MS`), store
APIs (`createInMemoryStore`, `EmailStore`, `EmailServiceOptions`,
`InMemoryStoreOptions`, `DEFAULT_STORE_MAX_ENTRIES`, `DEFAULT_STORE_TTL_MS`),
`createServer(adapter)` (a Hono app factory that does not listen by itself), and
adapter/transport APIs (`createAdapter`, `formatAddress`, `createResendTransport`) for
in-process use.

## Local development

Resend is a hosted API and does not need a local mail server or compose stack; the
Resend scaffold does not include `docker-compose.yml`, and the npm package includes no
compose files.

In scaffold mode, set `RESEND_API_KEY` in `backend/email/.env` and start the generated
HTTP service from `backend/email`:

```bash
pnpm dev
```

The npm package's public entry point is the library barrel (`dist/index.js`), which
exports `createEmailService` and a `createServer(adapter)` Hono app factory. Its
published manifest keeps `dev` and `start` helper scripts for local development in this
repository (the source tree and `.env` they assume are not included in the package), and
the tarball contains the compiled `dist/main.js` because `files` lists `dist`. npm does
not run those scripts when the package is installed, the package `exports` map does not
expose `dist/main.js`, and importing the package never starts an HTTP server. For a
ready-to-run HTTP service, use the scaffolded `backend/email/src/main.ts` (or its built
`dist/main.js`); to mount the routes in your own server, call `createServer(adapter)`.
