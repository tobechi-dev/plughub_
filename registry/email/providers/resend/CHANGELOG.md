# @plughub_/provider-email-resend

## 0.2.0

### Minor Changes

- [#129](https://github.com/tobechi-dev/plughub_/pull/129) [`e5322ff`](https://github.com/tobechi-dev/plughub_/commit/e5322ff76938ce967be8c8ef1adfb61c1a1de606) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Migrate the Resend and SMTP providers to the canonical `@plughub_/email`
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

## 0.1.0

### Minor Changes

- [#119](https://github.com/tobechi-dev/plughub_/pull/119) [`179b2ed`](https://github.com/tobechi-dev/plughub_/commit/179b2edc3ccb82cf1cec9edf92c1d3fd8b3c0fa0) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add configurable request timeouts, `AbortSignal` cancellation, bounded retries with backoff for transient failures, and sanitized HTTP provider errors for the email providers.

- [#120](https://github.com/tobechi-dev/plughub_/pull/120) [`464e06c`](https://github.com/tobechi-dev/plughub_/commit/464e06cea9f40b24c0d2bfa387a4b5aec5da06e5) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Align the email contracts and docs with send-only status tracking, and add an injectable bounded/TTL-aware status store and clock to the email services.

### Patch Changes

- [#121](https://github.com/tobechi-dev/plughub_/pull/121) [`847db1c`](https://github.com/tobechi-dev/plughub_/commit/847db1cfa12c5a406a5a5fad2a060e6d91c8800b) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Make generated provider scaffolds self-contained and private: inline tsconfigs, per-provider docs/config/instructions, runnable smoke tests, clean-room CI verification, and remove Resend's stray Mailpit compose file. Add the missing S3 README and `.env.example`.

- [#126](https://github.com/tobechi-dev/plughub_/pull/126) [`7ba6827`](https://github.com/tobechi-dev/plughub_/commit/7ba6827c887bd195abd9fe33d3077a50f06d9a29) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Harden release packaging: clean `dist` before every build, include `LICENSE` and complete publish metadata in every public package, align provider manifest and changelog versions with package versions, and verify packed tarballs plus a consumer smoke install in CI and the release workflow.

- [#118](https://github.com/tobechi-dev/plughub_/pull/118) [`c3d7966`](https://github.com/tobechi-dev/plughub_/commit/c3d7966c3b0aadffce453798183dce7806f1ac01) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Validate direct-service configuration and input with exported schemas, report config errors with environment variable names, map documented Resend fields, support SMTP boolean/TLS controls, and return typed `EmailError` failures for provider errors and malformed responses.

- [#117](https://github.com/tobechi-dev/plughub_/pull/117) [`147a7e7`](https://github.com/tobechi-dev/plughub_/commit/147a7e7ffaeb5e95e2fe70bb63acf5d398f0ee3c) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Share the email runtime source between Resend and SMTP via `registry/email/shared/` with a CI sync check.

## 0.0.1

### Patch Changes

- [#64](https://github.com/tobechi-dev/plughub_/pull/64) [`8b77f9e`](https://github.com/tobechi-dev/plughub_/commit/8b77f9e6aa2ed13a3c722e3c69b75d6b8cac56ac) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Fix Zod V4 breaking changes
