# Email package migration guide

This guide moves a legacy copied-source email project to Plughub's package-first Email architecture. It covers what changed, how to migrate imports and HTTP wiring, how optional Backkit-generated glue behaves now, and what remains legacy.

Check each package's npm page/changelog before installing; package versions in this repository's metadata are release targets until published. Storage S3 is **not** migrated by this guide; it remains on its legacy source-copy scaffold path pending a separate migration.

## What changed

| Area                   | Legacy copied-source project                                                                                                                                                                                               | Package-first architecture                                                                                                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime ownership      | `backend/email` contained copied shared runtime files (`src/adapter.ts`, `src/schemas.ts`, `src/store.ts`, `src/errors.ts`, `src/reliability.ts`, `src/lib.ts`, `src/index.ts`, etc.) synced from `registry/email/shared/` | Shared runtime lives once in `@plughub_/email` (`packages/email`). The old `registry/email/shared/` directory and sync script were removed.                                                                                                             |
| Application API        | Imported from a local `./backend/email/dist/index.js` or built scaffold                                                                                                                                                    | `@plughub_/email` root export: `EmailService`, `createEmailServiceFromTransport`, schemas/types, errors, bounded in-memory store                                                                                                                        |
| Provider-authoring API | Mixed into copied local runtime                                                                                                                                                                                            | `@plughub_/email/provider`: `createAdapter`, `Transport`, `OutgoingMail`, config helpers, neutral reliability helpers                                                                                                                                   |
| Provider packages      | Shipped copied runtime, Hono, `@hono/node-server`, `src/main.ts`, `createServer(adapter)`, `dev`/`start` scripts                                                                                                           | Depend on `@plughub_/email` with a compatible range; own provider config/transport/retry logic; keep compatibility re-exports; no Hono/Node server dependency, no `createServer`, no `main.ts`, no `dev`/`start` scripts                                |
| HTTP routes            | Scaffolded `src/main.ts` or provider `createServer(adapter)` returned a Hono app                                                                                                                                           | Optional `@plughub_/email-hono` exports only `createEmailApp(service): Hono`; service-only, no listener/lifecycle/`PORT`/shutdown; app owns `serve()` and shutdown                                                                                      |
| Backkit                | Copied provider source into `backend/<capability>/`; email HTTP server by default                                                                                                                                          | Optional thin glue generator. `backkit add email` defaults to in-process package glue; `--http` explicitly opts into an app-owned HTTP bootstrap with guardrails and warnings. No copied runtime; metadata missing fails clearly with no copy fallback. |
| Store/errors           | Local classes/arrays; `instanceof` across copies only within a project                                                                                                                                                     | Canonical `EmailError`/`isEmailError` with `instanceof` semantics shared when one compatible `@plughub_/email` is resolved; default bounded store 1000 records / 24h TTL, process-local, records only `sent` after provider acceptance                  |
| Versioning             | One copied snapshot per scaffold; provider versions roughly aligned                                                                                                                                                        | Independent package versions and explicit compatible ranges (no fixed/locked groups). Provider packages depend on a canonical range; capability manifest version tracks the contract separately.                                                        |

Breaking change: **provider `createServer` is removed** in the target provider releases. No deprecated alias is added. Install `@plughub_/email-hono` and use `createEmailApp(service)` with your own server bootstrap.

**Security note (SEC-02 remains open):** moving routes to `@plughub_/email-hono` and adding baseline guardrails to Backkit `--http` is not SEC-02 remediation. Neither adds authentication, authorization, sender/tenant policy, rate limiting, TLS, or a loopback default (the adapter adds no body-size limit either; the `--http` generator adds configurable body/timeout/concurrency/shutdown guards and loopback-first binding only). Do not expose HTTP publicly without separate application and reverse-proxy controls.

## Option 1: Migrate directly to packages (recommended)

Use packages when you do not need generated project files.

### 1. Install packages

In-process only:

```bash
npm install @plughub_/email @plughub_/provider-email-resend
# or @plughub_/provider-email-smtp
```

If your app keeps HTTP routes, install the optional adapter plus Hono and your server host:

```bash
npm install @plughub_/email @plughub_/provider-email-resend @plughub_/email-hono hono @hono/node-server
```

Use your package manager and check npm for currently available versions. Keep `@plughub_/email` as a single compatible resolved copy across your app, provider, and adapter.

### 2. Replace imports

Legacy copied-source imports looked like this:

```ts
// legacy backend/email built output
import { createEmailService, loadConfig } from './backend/email/dist/index.js'
import { EmailError, isEmailError } from './backend/email/dist/errors.js'
```

Replace them with package entry points:

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'
import { EmailError, isEmailError, SendEmailInputSchema } from '@plughub_/email'
```

Rules:

- Provider-specific `createEmailService`, `loadConfig`, config schema/resolver, transport factory, and provider constants/exports come from the provider package (`@plughub_/provider-email-resend` or `@plughub_/provider-email-smtp`).
- Canonical `EmailService` types, schemas, `EmailError`, `isEmailError`, store APIs, adapter/transport interfaces, and neutral reliability helpers come from `@plughub_/email` root.
- Provider authors implementing a custom transport/adapter import `@plughub_/email/provider` (`createAdapter`, `Transport`, `OutgoingMail`, `createRequestSignal`, `runWithRetries`, config helpers) and construct a service with `createEmailServiceFromTransport(transport, options)` from the root.
- Do not import `@plughub_/email/dist/...` or `@plughub_/email-hono/dist/...`; the `exports` maps reject deep imports. Providers explicitly re-export compatibility APIs (schemas, errors, store/transport helpers, timeout/retry defaults) so many existing imports from the provider package continue to work; `createServer` is the deliberate exception.

Custom transport migration:

```ts
import { createEmailServiceFromTransport } from '@plughub_/email'
import type { OutgoingMail, Transport } from '@plughub_/email/provider'

// Implement Transport.send(mail, options) using OutgoingMail shapes. The
// provider-authoring entry point also exports createAdapter, formatAddress,
// createRequestSignal, runWithRetries, and config helpers for that transport.
declare const transport: Transport
const email = createEmailServiceFromTransport(transport)
```

The canonical package has one runtime dependency, `zod`. Provider packages own provider-specific dependencies (Resend has none beyond canonical/`zod`; SMTP uses `nodemailer`). Neither email provider installs Hono or `@hono/node-server`.

### 3. Configuration and environment

Provider configuration fields did not change (Resend `RESEND_*`; SMTP `SMTP_*`), including defaults, bounds, and secret flags. `loadConfig(env = process.env)` still reads only the passed environment and does not load `.env` for you. Load `.env` with your runtime or pass a config object to `createEmailService`.

`PORT` is not provider configuration. In the legacy project it was read by `src/main.ts`. With packages, only your app-owned HTTP server chooses a host/port. Invalid configuration throws canonical `EmailError` with code `configuration_error` at construction for direct config objects (and from `loadConfig()`), naming the provider variable; no network call is made on invalid configuration.

Retry/timeout differences:

- Resend defaults remain timeout `10000` ms, max retries `2`, base delay `200` ms. HTTP retry helpers are private to the Resend provider (`isRetryableHttpStatus`, `parseRetryAfter` using canonical `MAX_RETRY_DELAY_MS=5000`), honoring `Retry-After` capped at 5000 ms. One `Idempotency-Key` is reused across retry attempts for a request.
- SMTP default max retries is **`0`** because SMTP has no standard idempotency key and retrying after an uncertain delivery can duplicate sends. Set `SMTP_MAX_RETRIES` explicitly (0–5) if you accept that risk. Timeout default remains `10000` ms.
- Both accept an `AbortSignal` (`sendEmail(input, { signal })` or `sendEmail(input, signal)`); aborted calls cancel in-flight work/backoff and map to `408` over HTTP. Timeouts bound each attempt, not a fixed total wall-clock deadline across retries.

### 4. Replace `createServer` and HTTP wiring

Legacy provider code:

```ts
// legacy — createServer was exported by the provider package
import { createEmailService, createServer } from '@plughub_/provider-email-resend'

const service = createEmailService(loadConfig())
const app = createServer(service)
```

Target code:

```ts
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const service = createEmailService(loadConfig())
const app = createEmailApp(service)

// App-owned bootstrap. SEC-02 remains open: no auth, rate limit, body cap, or TLS here.
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 })
```

`createEmailApp(service)` preserves the routes and status mapping: `GET /health` → `{ ok: true }`; `POST /emails` → `202` with email id; `GET /emails/:id`; `400` invalid JSON/input; `408` aborted; `502` provider rejected/unavailable; `504` provider timeout; `500` other failures. Server logs contain only error code and provider status (no provider response bodies or secrets). It takes a canonical `EmailService` only (no adapter union) and does not start listening, manage shutdown, or read `PORT`. Add request body limits, timeouts, concurrency bounds, authentication, authorization, rate limiting, and TLS in your app or reverse proxy if you expose it.

### 5. Store behavior and error identity

- The default store is bounded in-memory: `DEFAULT_STORE_MAX_ENTRIES=1000`, `DEFAULT_STORE_TTL_MS=24h`, oldest-first eviction, process-local. `getEmailStatus` returns records only while they remain in the store. For multiple instances/processes or persistence, pass a shared `EmailStore` implementation to `createEmailService(config, { store })`. Providers record only `sent` after acceptance; they do not emit AsyncAPI events or update records to delivered/bounced.
- `EmailError` and `isEmailError` preserve `instanceof` semantics. If your app imports them from `@plughub_/email` and a provider/adapter resolves a different incompatible copy, `instanceof` fails. Align ranges and dedupe so one compatible `@plughub_/email` copy is installed; verify with `pnpm why @plughub_/email` or `npm ls @plughub_/email`.

### 6. Remove copied source and legacy scripts

After migrating callers, tests, and HTTP wiring:

1. Remove the old `backend/email` directory (or keep it read-only while verifying, then remove). Do not leave `createServer`, `src/main.ts`, or copied `shared` runtime files in active use.
2. Remove legacy `dev`/`start` scripts that referenced the copied `src/main.ts`. If you own an HTTP server now, keep your own scripts. In-process apps have no HTTP dev/start script.
3. Remove dependencies that existed only for the legacy provider runtime if no longer used (for example provider no longer installs Hono/`@hono/node-server`); keep `@plughub_/email-hono`/`hono`/`@hono/node-server` only if your app serves HTTP.
4. Update tests that imported copied paths (`./backend/email/src/...`) to import package APIs. For tests needing no real network, inject fake transports/`fetch` or pass a `Transport` to `createEmailServiceFromTransport`; never use live Resend credentials.
5. Delete any local sync scripts or snapshots of `registry/email/shared/`; there is no shared runtime sync step anymore.

## Option 2: Use Backkit-generated package glue

If you want generated project files, Backkit now generates thin glue instead of copying runtime source.

```bash
# Default: in-process package glue
npx @plughub_/backkit add email --provider resend

# Explicit opt-in: app-owned HTTP bootstrap with guardrails and warnings
npx @plughub_/backkit add email --provider resend --http
```

Default generated files in `backend/email`:

`package.json` (private, dependencies only `@plughub_/email` + selected provider, no `prepack`), `src/email.ts` (`createEmailServiceFromEnv` thin glue around package exports), `.env.example`, `.env` (mode `0600`), `backkit.json`, `tsconfig.json`, `README.md`, and `tests/smoke.test.ts`. There is no HTTP server, Hono dependency, `createServer`, `dev`/`start` script, or copied runtime.

`--http` adds `src/app.ts` (mounts `createEmailApp(service)` with body limit, timeout, and concurrency middleware), `src/main.ts` (app-owned `@hono/node-server` bootstrap, loopback `127.0.0.1` default, graceful SIGINT/SIGTERM shutdown), package dependencies `@plughub_/email-hono`, `hono`, and `@hono/node-server`, and `dev`/`start` scripts loading `.env`.

HTTP guardrails and warnings:

| Setting                   | Default           | Result                                                            |
| ------------------------- | ----------------- | ----------------------------------------------------------------- |
| `HOST`                    | `127.0.0.1`       | Non-loopback override warns prominently; not supported by default |
| `PORT`                    | `8787`            | Listen port                                                       |
| `MAX_BODY_BYTES`          | `1048576` (1 MiB) | Oversized body gets `413` before JSON parsing/logging             |
| `REQUEST_TIMEOUT_MS`      | `30000` (30s)     | Exceeded request gets `504`                                       |
| `MAX_CONCURRENT_REQUESTS` | `10`              | Excess in-flight requests get `503`                               |
| `SHUTDOWN_TIMEOUT_MS`     | `10000` (10s)     | Bounded graceful shutdown drain                                   |

CLI output, generated README, `.env.example`, and startup logs warn that this scaffold has **no authentication, authorization, sender/tenant policy, rate limiting, or TLS** and that SEC-02 remains open. Guardrails are baseline DoS controls, not full hardening.

### Backkit overwrite, backup, and metadata behavior

- **Backup-first `--force`:** re-running `add email ... --force` requires/creates a sibling timestamped backup (for example `backend/email.backup-<timestamp>`) before modifying files. Backup failure aborts with `BACKUP_FAILED` and leaves files untouched. User files stay in the backup.
- **`.env` handling:** same provider preserves `.env`; switching providers saves the previous `.env` to `.env.bak` with mode `0600` and creates a new `.env` (mode `0600`). Merge secrets/values manually and remove `.env.bak` when finished.
- **Metadata:** `backkit.json` records generator version, capability/provider versions, package names and explicit ranges, mode (`in-process`/`http`), owned/generated file list, and timestamp. If registry package metadata is missing/invalid, generation fails with `INVALID_REGISTRY_METADATA`; there is no copy fallback. If root project `backkit.json` cannot be updated after generation, `add` fails with `METADATA_WRITE_FAILED` and rolls back the target (restoring from backup or removing a newly generated target); the backup is retained.
- **No legacy source copy:** the CLI registry bundle excludes Email provider `src` and has no `registry/email/shared`; generated Email projects contain only glue/config/tests.

## Legacy projects and `examples/basic-api/backend/email`

Previously generated copied-source Email projects are frozen legacy snapshots: they are not auto-updated, auto-deleted, or rewritten by this migration. The repository's `examples/basic-api/backend/email` is such a snapshot and stays untouched as a legacy reference; it should not be treated as the current template. If you maintain a repo with an old `backend/email`, follow Option 1 or regenerate with Option 2, then remove the old snapshot once your migration is verified. If such a snapshot contains credentials in committed files, handle credential exposure through your own security process; do not copy secrets into new files or issues.

## Storage S3 remains legacy

Storage S3 is in-process only and still uses its existing Backkit source-copy scaffold (`backend/storage/` with copied provider source, no `dev`/`start` scripts) and npm package `@plughub_/provider-storage-s3`. It has no canonical storage package or HTTP server yet. This guide does not migrate Storage; treat its source-copy scaffold as a legacy path pending a separate design/release.

## Verification checklist

- [ ] Imports use package entry points (no `./backend/email/dist/...` and no `@plughub_/email/dist/...`).
- [ ] No active `createServer` call; HTTP apps use `createEmailApp(service)` and own their server bootstrap/shutdown.
- [ ] One compatible `@plughub_/email` copy is resolved; `EmailError`/`isEmailError` pass across app, provider, and adapter tests.
- [ ] Config validation still rejects invalid env at construction with canonical `EmailError` and makes no network call.
- [ ] Retry/timeout/abort behavior matches expected provider defaults (Resend retries 2; SMTP retries 0 unless explicitly set).
- [ ] Status store limits/sharing are understood for your deployment.
- [ ] Generated Backkit projects were reviewed; `.env` mode is `0600`, backups are kept/removed deliberately, and `.env.bak` is removed after provider switches.
- [ ] HTTP exposure has separate authentication/authorization, rate limiting, body limits, and TLS controls; SEC-02 is treated as open.
- [ ] Storage S3 remains on its documented legacy path if still in use.
