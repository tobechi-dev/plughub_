# SMTP Provider

Send emails through any SMTP server. This provider package depends on the canonical [`@plughub_/email`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email) runtime and implements the [email capability](../../README.md).

## Installation and usage

Install the provider package; `@plughub_/email` is installed transitively and can also be declared directly when importing canonical types, schemas, or errors. `nodemailer` is the provider's own transport dependency.

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-smtp'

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

Boolean SMTP variables accept `true`/`false`, `1`/`0`, `yes`/`no`, and `on`/`off` (case-insensitive); any other value is rejected. `SMTP_PORT` must be an integer between 1 and 65535. `SMTP_SECURE` enables implicit TLS; use `SMTP_REQUIRE_TLS=true` to require STARTTLS on non-implicit-TLS connections. Timeout and retry variables must be integers within their documented bounds. Direct `createEmailService()` config objects are validated with the same schema at construction and report errors with `SMTP_*` names as canonical `EmailError` `configuration_error`.

## Hosting and HTTP integration

This is a library-first provider package. Older versions also shipped a copied HTTP bootstrap (`src/main.ts`), a `createServer(adapter)` export, `dev`/`start` scripts, and Hono/`@hono/node-server` dependencies. Those surfaces were removed in the package migration:

- No HTTP server is started by importing or calling this package.
- `createServer` is no longer exported.
- Hono and `@hono/node-server` are not installed by this provider.
- `dev`/`start` scripts and `dist/main.js` are not part of this package.
- `docker-compose.yml` is not part of the npm package.

To serve the email routes yourself, mount the canonical service with the optional [`@plughub_/email-hono`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email-hono) adapter and own the Node `serve` bootstrap in your application:

```ts
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-smtp'

const service = createEmailService(loadConfig())
const app = createEmailApp(service)
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 })
```

> **Not production-hardened (SEC-02 remains open).** The service and route adapter provide no authentication, authorization, sender/tenant policy, rate limiting, or TLS. Do not expose an HTTP server publicly without separate application and reverse-proxy controls. Backkit's optional `--http` scaffold adds basic loopback-first defaults and request guardrails, not a complete security boundary.

A legacy source-copy project generated before this migration is a frozen snapshot; it is not updated automatically. See the repository's `docs/email-packages-migration.md` migration guide for moving to packages.

## Field mapping and unsupported fields

`from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `text`, `html`, `headers`, and attachments (`filename`, `contentType`, base64 `content`, `contentId` → `cid`) are mapped to the Nodemailer message. Attachment `content` is base64-encoded in the canonical input schema; the SMTP transport passes `encoding: 'base64'` to Nodemailer so the bytes arrive unchanged (text and binary) instead of being base64-encoded twice. `tags` are accepted by the canonical input schema but are not mapped to SMTP messages because SMTP has no standard tag header.

## Status records and stores

`sendEmail()` records `status: 'sent'` only after the SMTP server accepts the message. The provider does not implement delivered/bounced/complained transitions or emit email lifecycle events; `getEmailStatus()` returns the stored record unchanged, and the AsyncAPI event contract is future/non-normative.

`createEmailService(config, { store, now })` accepts an injectable `EmailStore` and clock from `@plughub_/email`. The default `createInMemoryStore()` is bounded and TTL-aware: up to 1000 records, 24-hour TTL, oldest-first eviction, with `size()` and `prune()` helpers. It is process-local: records are lost on restart, and another service instance or process cannot see them unless you pass the same `store`. The routes in `@plughub_/email-hono` use the service's store, so `GET /emails/{id}` returns `404` for unknown, expired, evicted, or other-instance records unless the application shares a store.

## Timeouts, retries, and cancellation

- `timeoutMs` (default `10000`) is passed to Nodemailer as `connectionTimeout`, `greetingTimeout`, and `socketTimeout`, and also bounds each send attempt. On timeout, the transporter is closed and canonical `EmailError` is thrown with code `provider_timeout` (`retryable: true`). `timeoutMs` bounds each attempt; retries can extend the total wall-clock duration of `sendEmail`, so there is no fixed total deadline.
- `sendEmail(input, { signal })` and the shorthand `sendEmail(input, signal)` accept an `AbortSignal`. Pre-aborted requests fail with code `aborted` before sending; aborting in flight closes the transporter and cancels retry backoff.
- SMTP retries are disabled by default (`maxRetries: 0`) because SMTP has no standard idempotency key and retrying after an uncertain delivery can duplicate sends. When enabled (up to 5), only transient SMTP/network failures (`4xx` responses, connection errors, and timeouts) are retried with exponential backoff and jitter. Authentication and permanent `5xx` rejections are never retried. SMTP has no standard `Retry-After` semantics.

## Errors and compatibility exports

Configuration errors use code `configuration_error`. Invalid input throws `EmailError` with code `invalid_request` before the transport is called. Invalid provider responses (missing/blank `messageId`) throw `provider_invalid_response`. Authentication and permanent SMTP rejections use `provider_rejected` (with `providerStatus` when available), temporary `4xx`/network failures use `provider_unavailable`, timeouts use `provider_timeout`, cancellation uses `aborted`, and other failures use `provider_error`. Errors expose `retryable` and never echo upstream server bodies or config secrets.

This package keeps explicit compatibility re-exports from the canonical runtime so existing imports keep working, except for the removed `createServer`: `EmailError` and `isEmailError` are the canonical classes from `@plughub_/email` (shared identity across packages that resolve the same canonical version), along with canonical schemas/types, store APIs, adapter/transport helpers, timeout/retry defaults, and `DEFAULT_SMTP_MAX_RETRIES`. The provider also exports `createEmailService`, `loadConfig`, `SmtpConfigSchema`, `resolveSmtpConfig`, and `createNodemailerTransport`. Internal canonical helpers are not exported.

`@plughub_/email-hono` maps errors to stable HTTP responses without echoing provider diagnostics: `400` for invalid JSON/input, `408` for aborted requests, `502` for `provider_rejected`/`provider_unavailable`, `504` for `provider_timeout`, and `500` for other provider failures. Server-side logs contain only the error code and provider status.

## Local development

Only the old source-copy scaffold included `docker-compose.yml`; the npm package and package-based Backkit scaffold do not. To exercise SMTP locally, run any SMTP server yourself, such as Mailpit via `docker run` or your own compose file, and point `SMTP_HOST`/`SMTP_PORT` at it. The package's `.env.example` contains placeholder values only. Tests use Nodemailer mocks and a local fake SMTP server; they never deliver real mail or require real credentials.
