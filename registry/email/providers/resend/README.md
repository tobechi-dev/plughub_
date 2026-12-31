# Resend Provider

Send emails through the Resend HTTP API. This provider package depends on the canonical [`@plughub_/email`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email) runtime and implements the [email capability](../../README.md).

## Installation and usage

Install the provider package; `@plughub_/email` is installed transitively and can also be declared directly when importing canonical types, schemas, or errors.

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())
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

`createEmailService(config, options)` validates configuration at construction and returns a canonical `EmailService` from `@plughub_/email`. `loadConfig(env = process.env)` reads and validates the configuration below; importing this package never starts an HTTP server or reads `.env` automatically.

### Environment configuration

| Variable                     | Required | Description                                                      |
| ---------------------------- | -------- | ---------------------------------------------------------------- |
| `RESEND_API_KEY`             | yes      | Resend API key                                                   |
| `RESEND_TIMEOUT_MS`          | no       | Per-attempt request timeout in ms (1–300000, default `10000`)    |
| `RESEND_MAX_RETRIES`         | no       | Maximum retry attempts for transient failures (0–5, default `2`) |
| `RESEND_RETRY_BASE_DELAY_MS` | no       | Base retry backoff in ms (0–60000, default `200`)                |

The API key is trimmed, must be non-empty, and must not contain whitespace or control characters. Timeout and retry values must be integers within their documented bounds. Invalid configuration throws a canonical `EmailError` with code `configuration_error` and names the corresponding `RESEND_*` environment variable. The direct factory validates at construction rather than at first send.

## Hosting and HTTP integration

This is a library-first provider package. Older versions also shipped a copied HTTP bootstrap (`src/main.ts`), a `createServer(adapter)` export, `dev`/`start` scripts, and Hono/`@hono/node-server` dependencies. Those surfaces were removed in the package migration:

- No HTTP server is started by importing or calling this package.
- `createServer` is no longer exported.
- Hono and `@hono/node-server` are not installed by this provider.
- `dev`/`start` scripts and `dist/main.js` are not part of this package.

To serve the email routes yourself, mount the canonical service with the optional [`@plughub_/email-hono`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email-hono) adapter and own the Node `serve` bootstrap in your application:

```ts
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const service = createEmailService(loadConfig())
const app = createEmailApp(service)
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 })
```

> **Not production-hardened (SEC-02 remains open).** The service and route adapter provide no authentication, authorization, sender/tenant policy, rate limiting, or TLS. Do not expose an HTTP server publicly without separate application and reverse-proxy controls. Backkit's optional `--http` scaffold adds basic loopback-first defaults and request guardrails, not a complete security boundary.

A legacy source-copy project generated before this migration is a frozen snapshot; it is not updated automatically. See the repository's `docs/email-packages-migration.md` migration guide for moving to packages.

## Direct service and field mapping

`createEmailService()` validates config at construction and `sendEmail()` validates `SendEmailInput` with the same canonical schema before calling the transport. Every schema field is mapped to the Resend API payload:

- `from`, `to`, `cc`, `bcc`, `replyTo` → `from`, `to`, `cc`, `bcc`, `reply_to`
- `subject`, `text`, `html`, `headers` → the matching Resend payload fields
- `tags` → `[{ name: 'tag', value: tag }]`
- attachment `filename`, `content`, `contentType`, `contentId` → `filename`, `content`,
  `content_type`, `content_id`

`content` is base64-encoded, as required by the Resend API and the canonical schema. Addresses with display names are quoted and escaped per RFC 5322.

## Status records and stores

`sendEmail()` records `status: 'sent'` only after Resend accepts the message. The provider does not implement delivered/bounced/complained transitions or emit email lifecycle events; `getEmailStatus()` returns the stored record unchanged, and the AsyncAPI event contract is future/non-normative.

`createEmailService(config, { store, now })` accepts an injectable `EmailStore` and clock from `@plughub_/email`. The default `createInMemoryStore()` is bounded and TTL-aware: up to 1000 records, 24-hour TTL, oldest-first eviction, with `size()` and `prune()` helpers. It is process-local: records are lost on restart, and another service instance or process cannot see them unless you pass the same `store`. The routes in `@plughub_/email-hono` use the service's store, so `GET /emails/{id}` returns `404` for unknown, expired, evicted, or other-instance records unless the application shares a store.

## Timeouts, retries, and cancellation

- Each request attempt is aborted after `timeoutMs` (default `10000`) and throws canonical `EmailError` with code `provider_timeout` (`retryable: true`). `timeoutMs` bounds each attempt; retries and `Retry-After` waits can extend the total wall-clock duration of `sendEmail`, so there is no fixed total deadline.
- `sendEmail(input, { signal })` and the shorthand `sendEmail(input, signal)` accept an `AbortSignal`. An already-aborted request fails with code `aborted` before calling `fetch`; aborting in flight cancels the request and any retry backoff.
- Transient failures — HTTP `408`, `429`, `5xx`, network errors, and request timeouts — are retried up to `maxRetries` (default `2`) with exponential backoff and jitter. `Retry-After` headers in seconds or HTTP-date form are honored (capped at 5000 ms) and exposed as `error.retryAfterMs`. The Resend HTTP retry helpers are private to this provider.
- Permanent `4xx` responses (`400`, `401`, `403`, `404`, `422`, etc.) are not retried.
- A single `Idempotency-Key` is generated per `sendEmail` call and reused across all retry attempts to reduce duplicate sends when a response is lost.

## Errors and compatibility exports

Configuration errors use code `configuration_error`. Invalid input throws `EmailError` with code `invalid_request` before the transport is called. Malformed or non-conforming provider responses (invalid JSON, missing or non-string/blank id) throw `provider_invalid_response`. Permanent 4xx provider responses use `provider_rejected`; `408`, `429`, 5xx, network failures, and timeouts use `provider_unavailable` / `provider_timeout`; cancellation uses `aborted`. Errors expose `retryable`, `providerStatus`, and `retryAfterMs` where applicable and never include upstream response bodies or config secrets.

This package keeps explicit compatibility re-exports from the canonical runtime so existing imports keep working, except for the removed `createServer`: `EmailError` and `isEmailError` are the canonical classes from `@plughub_/email` (shared identity across packages that resolve the same canonical version), along with canonical schemas/types, store APIs, adapter/transport helpers, timeout/retry defaults, and `DEFAULT_MAX_RETRIES`. The provider also exports `createEmailService`, `loadConfig`, `ResendConfigSchema`, `resolveResendConfig`, and `createResendTransport`. Internal canonical helpers and the Resend HTTP retry helpers are not exported.

`@plughub_/email-hono` maps errors to stable HTTP responses without echoing provider diagnostics: `400` for invalid JSON/input, `408` for aborted requests, `502` for `provider_rejected`/`provider_unavailable`, `504` for `provider_timeout`, and `500` for other provider failures. Server-side logs contain only the error code and provider status.

## Local development

Resend is a hosted API and does not need a local mail server or compose stack; the Resend provider does not include `docker-compose.yml`, and the npm package includes no compose files. Tests use injected `fetch` stubs and placeholders, never live Resend credentials or network calls.
