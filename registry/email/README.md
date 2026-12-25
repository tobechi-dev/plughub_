# Email Capability

Send transactional emails and look up the stored status record for a sent email.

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
- Status records live in an injectable `EmailStore`. Both providers accept
  `createEmailService(config, { store, now })` so applications can share records or
  supply their own store implementation and clock.
- The default store is process-local, in-memory, and bounded: up to 1000 records with a
  24-hour TTL. Expired records are pruned and the oldest record is evicted when full.
  Records are lost on restart and are not shared between service instances, processes,
  or the HTTP server unless you inject the same store.
- The HTTP service (`src/main.ts`) uses its own default in-memory store.
  `GET /emails/{id}` returns `404` for unknown, expired, evicted, or other-instance
  records.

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

[`openapi.yaml`](./openapi.yaml) defines the scaffolded HTTP service's `POST /emails`,
`GET /emails/{id}`, and `GET /health` routes. `GET /health` returns `200` with
`{"ok": true}`. For the email operations it documents the responses the providers
actually return: `202`, `400`, `408`, `500`, `502`, and `504` for `POST /emails`, and
`200`, `404`, and `500` for `GET /emails/{id}`. There is no `422` response;
unprocessable input is rejected as `400 invalid_request`. The npm email packages do
not start a listening HTTP server when imported; they export a `createServer(adapter)`
Hono app factory so you can mount these routes in your own server, and the scaffolded
`src/main.ts` is the ready-to-run process entry point.

## Providers

See [`providers/`](./providers) for concrete implementations.

## Files

- [`openapi.yaml`](./openapi.yaml) — synchronous HTTP contract
- [`asyncapi.yaml`](./asyncapi.yaml) — future, non-normative event contract
- [`schemas.yaml`](./schemas.yaml) — shared JSON Schemas
