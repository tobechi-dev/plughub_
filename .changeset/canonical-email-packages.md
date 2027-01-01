---
"@plughub_/email": none
"@plughub_/email-hono": none
---

Introduce the new canonical Email packages at `0.1.0` (no version bump from their
initial package version):

- `@plughub_/email`: root application API (`EmailService`,
  `createEmailServiceFromTransport`, bounded in-memory store, schemas/errors)
  and `./provider` authoring API (`Transport`, adapter/config/reliability helpers).
  Runtime dependency is only `zod`.
- `@plughub_/email-hono`: optional HTTP adapter exporting `createEmailApp(service)`
  and the existing `/health`, `POST /emails`, and `GET /emails/:id` contract.
  It does not start a server; apps own listening, binding, limits, and shutdown.

Migration/SEC-02: providers no longer export `createServer`; mount
`createEmailApp(service)` in an app-owned server. The adapter is not
production-hardened: no authentication, authorization, rate limiting, body-size
limit, TLS, or loopback default. SEC-02 remains open.
