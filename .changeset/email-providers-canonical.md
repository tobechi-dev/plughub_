---
"@plughub_/provider-email-resend": minor
"@plughub_/provider-email-smtp": minor
---

Migrate the Resend and SMTP providers to the canonical `@plughub_/email`
package and remove their copied shared runtime, Hono dependencies, HTTP server
entry points, and `createServer` export.

Breaking/migration:

- `createServer` is removed from both providers. Install `@plughub_/email-hono`
  explicitly and mount `createEmailApp(createEmailService(loadConfig()))` in an
  app-owned server with its own auth, rate limiting, body limits, and shutdown.
- The provider packages no longer depend on `hono` or `@hono/node-server`, and no
  longer include `main.ts`, `server.ts`, `dev`, or `start`.
- Existing compatibility exports (config schemas, `loadConfig`,
  `createEmailService`, `EmailError`/`isEmailError`, schemas, retry constants,
  and transports) remain. `EmailError` is now the canonical class from
  `@plughub_/email`, so avoid installing duplicate canonical copies.
- Resend keeps `DEFAULT_MAX_RETRIES = 2` with HTTP retry handling kept private to
  the provider; SMTP keeps `DEFAULT_SMTP_MAX_RETRIES = 0`.

Security: optional HTTP wiring is not production-hardened (no authentication,
authorization, rate limiting, body-size limit, TLS, or loopback default); SEC-02
remains open.
