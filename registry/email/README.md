# Email Capability

Send transactional emails and look up the stored status record for a sent email.

## Packages

Email is delivered as package-first libraries:

- [`@plughub_/email`](../../packages/email/README.md) is the canonical runtime.
  It exports the application API from the package root (`EmailService`,
  `createEmailServiceFromTransport`, schemas, errors, and the bounded in-memory
  store) and the provider-authoring API from `@plughub_/email/provider`.
- Provider packages implement the capability on top of the canonical runtime:
  `@plughub_/provider-email-resend` and `@plughub_/provider-email-smtp`.
- [`@plughub_/email-hono`](../../packages/email-hono/README.md) is an optional
  HTTP adapter exporting `createEmailApp(service)`. It returns a Hono app but
  does not start a server, bind a port, or add authentication, authorization,
  rate limiting, body-size limits, or TLS. SEC-02 remains open; do not expose a
  server publicly without separate application or reverse-proxy controls.
- Backkit is an optional installer/glue generator. `backkit add email` generates
  a thin in-process application by default; `backkit add email --http` explicitly
  adds an app-owned HTTP bootstrap using `@plughub_/email-hono` with loopback-first
  binding, a request body cap, request timeout, bounded concurrency, graceful
  shutdown, and warnings. Legacy copied-source `backend/email` projects are
  frozen snapshots; see
  [`docs/email-packages-migration.md`](../../docs/email-packages-migration.md).

## Operations

| Operation        | Type | Purpose                                                               |
| ---------------- | ---- | --------------------------------------------------------------------- |
| `sendEmail`      | sync | Send a single email and record it as `sent` after provider acceptance |
| `getEmailStatus` | sync | Look up the stored status record for a sent email                     |

## Delivery status and store

Current Resend and SMTP providers implement send-only status tracking:

- `sendEmail` records `status: 'sent'` only after the provider accepts the message. No
  code path produces `queued`, `delivered`, `bounced`, `complained`, or `failed`, and
  stored records are never updated after creation.
- Status records live in an injectable `EmailStore`. Providers expose
  `createEmailService(config, { store, now })` so applications can share records or
  supply their own store implementation and clock. Applications using the canonical
  runtime directly can inject the same store options into
  `createEmailServiceFromTransport(transport, { store, now })`.
- The default store is process-local, in-memory, and bounded: up to 1000 records with a
  24-hour TTL. Expired records are pruned and the oldest record is evicted when full.
  Records are lost on restart and are not shared between service instances, processes,
  or app-owned HTTP servers unless you inject the same store.
- `GET /emails/{id}` through an app mounted with `@plughub_/email-hono` returns `404`
  for unknown, expired, evicted, or other-instance records.

## Events (future, non-normative)

No provider emits events yet. [`asyncapi.yaml`](./asyncapi.yaml) and
`schemas.yaml#/$defs/EmailEvent` describe planned lifecycle channels (`email.sent`,
`email.delivered`, `email.bounced`, `email.complained`) for future work. Do not rely on
these channels or payloads today.

## Guarantees

- `id` returned by `sendEmail` is stable across `getEmailStatus` calls while the record
  remains in the store.
- A successful `sendEmail` returns only after the provider accepts the message. Each
  provider attempt is bounded by the configured timeout (`timeoutMs`, default `10000`
  ms); retries (`maxRetries`) and retry delays can extend total wall-clock time. There
  is no fixed 5-second total deadline.
- Stored records are immutable in the current implementation: `status` is always
  `sent`.
- Provider-specific timeout, retry, and idempotency behavior is documented in each
  provider README.

## HTTP contract

[`openapi.yaml`](./openapi.yaml) defines the HTTP route behavior exposed when an
application mounts `createEmailApp(service)` from `@plughub_/email-hono`:
`POST /emails`, `GET /emails/{id}`, and `GET /health`. `GET /health` returns `200` with
`{"ok": true}`. For the email operations it documents the responses the providers
actually return: `202`, `400`, `408`, `500`, `502`, and `504` for `POST /emails`, and
`200`, `404`, and `500` for `GET /emails/{id}`. There is no `422` response;
unprocessable input is rejected as `400 invalid_request`. Provider packages do not
start an HTTP server and do not export `createServer`; applications own serving,
binding, limits, and shutdown. Optional Backkit HTTP scaffolds add baseline
body/timeout/concurrency/shutdown guardrails and loopback-first defaults, but they do
not close SEC-02.

## Providers

See [`providers/`](./providers) for concrete implementations.

## Files

- [`openapi.yaml`](./openapi.yaml) — synchronous HTTP contract for an app-owned server
- [`asyncapi.yaml`](./asyncapi.yaml) — future, non-normative event contract
- [`schemas.yaml`](./schemas.yaml) — shared JSON Schemas
