# @plughub_/email-hono

Optional Hono HTTP adapter for `@plughub_/email`. It exposes one factory, `createEmailApp(service)`, which returns a Hono app. It does not start a listener or bundle a Node server bootstrap.

## Installation

```bash
npm install @plughub_/email @plughub_/email-hono hono
```

For an example app, install a provider such as `@plughub_/provider-email-resend` or `@plughub_/provider-email-smtp` alongside `@plughub_/email`. The generated Backkit HTTP scaffold (`backkit add email --provider ... --http`) adds `@hono/node-server` in the generated application for its own `serve` bootstrap.

## Usage

```ts
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())

const app = createEmailApp(email)

// Or mount under a prefix:
// app.route('/email', createEmailApp(email))

serve({ fetch: app.fetch, port: 3000, hostname: '127.0.0.1' })
```

`@hono/node-server` is not a dependency of this package; the snippet above shows application-owned bootstrap code. The Hono app exports the existing routes:

- `GET /health` → `200 { "ok": true }`
- `POST /emails` → `202` with a send result; `400` invalid JSON/input, `408` aborted, `504` provider timeout, `502` provider rejected/unavailable, `500` other provider failure
- `GET /emails/:id` → `200` record or `404` not found; `500` on lookup failure

Error logs contain only error codes and provider status values, never request bodies, provider response bodies, or secrets.

## Security warning (SEC-02)

This package is **not a production-hardened public gateway**. Moving the routes out of provider packages does not add authentication, authorization, tenant/sender policy, rate limiting, request body-size limits, request timeouts, TLS termination, or a loopback binding default. Applications must own those controls and should bind to loopback behind authenticated infrastructure before any public exposure. SEC-02 remains open and is not resolved by migrating to this package.

## Relationship to the canonical package

- `@plughub_/email` owns schemas, errors, store, service, and provider-authoring APIs.
- `@plughub_/email-hono` depends only on `@plughub_/email` and `hono` and accepts a canonical `EmailService` (or compatible object with `sendEmail`/`getEmailStatus`). There is no `createServer` alias and no adapter/service union.
- Providers no longer ship HTTP routes or depend on Hono.
