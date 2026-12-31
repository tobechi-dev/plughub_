# Quickstart

This guide adds email to a Node project and sends a message through Resend or an SMTP server. Plughub is package-first: install the canonical runtime together with a provider package and import it in-process. The optional Backkit CLI can generate a thin project with package dependencies and configuration files when you want them checked into your repo.

You need Node.js 22.11 or newer, a package manager, and a terminal. Commands use package names without assuming a version; check npm (`npm view <package> version`) for the versions currently published. Run commands from your project root unless a step changes directory.

## 1. Install the email packages

```bash
npm install @plughub_/email @plughub_/provider-email-resend
```

Use `@plughub_/provider-email-smtp` instead of `@plughub_/provider-email-resend` for SMTP. The provider package depends on a compatible `@plughub_/email` range; declaring the canonical package explicitly is recommended when your app imports canonical types, schemas, stores, or `EmailError`. Both email providers return the same canonical `EmailService` interface.

### 2. Set the provider configuration

Both provider packages export `loadConfig()`, which reads and validates `process.env`. It does not read a `.env` file automatically. Load the file with your runtime or framework, or pass a config object directly.

Resend:

```dotenv
RESEND_API_KEY=re_your_api_key
```

Optional Resend settings: `RESEND_TIMEOUT_MS` (default `10000`), `RESEND_MAX_RETRIES` (default `2`), and `RESEND_RETRY_BASE_DELAY_MS` (default `200`).

SMTP, with values pointing at a local SMTP server:

```dotenv
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=dev
SMTP_PASSWORD=dev
SMTP_SECURE=false
```

Optional SMTP settings: `SMTP_REQUIRE_TLS` (default `false`), `SMTP_TIMEOUT_MS` (default `10000`), `SMTP_MAX_RETRIES` (default `0`), and `SMTP_RETRY_BASE_DELAY_MS` (default `200`). `PORT` is not part of provider configuration; only an optional app-owned HTTP server uses a listen port.

For example, run your app with Node's env-file flag:

```bash
node --env-file=.env app.js
```

Or pass the config object yourself:

```ts
import { createEmailService } from '@plughub_/provider-email-resend'

const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
```

### 3. Send an email in-process

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())

const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'This went through the email provider package.',
})

console.log(result.id)
console.log(await email.getEmailStatus(result.id))
```

For SMTP, install `@plughub_/provider-email-smtp`, set the `SMTP_*` variables above, and use the same calls. To read messages in Mailpit, point `SMTP_*` at an SMTP server you run locally; neither email package includes a compose file.

Importing the packages never starts an HTTP server. Each send records `status: 'sent'` after provider acceptance. The default store is process-local in-memory, bounded to 1000 records with a 24-hour TTL and oldest-first eviction. Pass a custom `store` to `createEmailService(config, { store })` if multiple instances or processes need shared status records.

### 4. Optional: expose the email routes over HTTP

The routes (`POST /emails`, `GET /emails/:id`, and `GET /health`) live in the optional `@plughub_/email-hono` adapter. It exports `createEmailApp(service)` and returns a Hono app; it is service-only and does not listen, bind a port, or manage shutdown. Install it with Hono and, if you use Node's server, `@hono/node-server`:

```bash
npm install @plughub_/email-hono hono @hono/node-server
```

```ts
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const service = createEmailService(loadConfig())
const app = createEmailApp(service)

// App-owned server bootstrap: this starts listening in your process.
// SEC-02 remains open: no authentication, authorization, rate limiting, body-size
// limit, or TLS is added by the adapter. Add controls before public exposure.
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 })
```

`POST /emails` validates JSON and input and returns `202` with an email id. `GET /emails/:id` reads the service's store, and `GET /health` returns `{ "ok": true }`. The adapter maps errors to `400` (invalid JSON/input), `408` (aborted), `502` (provider rejected/unavailable), `504` (provider timeout), and `500` (other failures), and logs only sanitized error fields. Provider `createServer` was removed; use `createEmailApp(service)`.

> **SEC-02 warning:** `@plughub_/email-hono` is not a production-hardened HTTP gateway. It adds no authentication, authorization, sender/tenant policy, rate limiting, body-size limit, or TLS, and defaults no port or host. If you expose it, own the bootstrap and put authentication, rate limiting, and TLS in your app or reverse proxy.

### 5. Add storage

Storage remains on its existing legacy source-copy scaffolding path and npm provider package; it is in-process only and has no HTTP server.

From npm:

```bash
npm install @plughub_/provider-storage-s3
```

```ts
import { createStorageService, loadConfig } from '@plughub_/provider-storage-s3'

const storage = createStorageService(loadConfig())

try {
  const uploaded = await storage.uploadFile(
    'uploads',
    'hello.txt',
    Buffer.from('hello'),
    'text/plain',
  )
  console.log(uploaded.bucket, uploaded.key, uploaded.etag)

  const url = await storage.getDownloadUrl('uploads', 'hello.txt', {
    expiresInSeconds: 600,
  })
  console.log(url)
} finally {
  storage.close()
}
```

Configure `S3_ENDPOINT` (with `http://` or `https://`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and optionally `S3_REGION` (`us-east-1` by default) and `S3_PRESIGN_EXPIRY_SECONDS` (`1`–`604800`, default `3600`). Point them at any S3-compatible service, including MinIO or Cloudflare R2. `loadConfig()` does not load `.env` automatically.

If you want Storage's legacy source-copy scaffold, run `npx @plughub_/backkit add storage` from your project root. It copies `registry/storage/providers/s3` into `backend/storage/`, generates `backend/storage/.env` (`0600`), and has no `dev` or `start` script. Install dependencies and build the generated TypeScript before importing it from plain Node:

```bash
cd backend/storage
pnpm install # only if dependencies are not installed yet
pnpm build
```

```ts
import { createStorageService, loadConfig } from './backend/storage/dist/index.js'

const storage = createStorageService(loadConfig())
```

## Optional: Backkit-generated email glue

Backkit is optional. Use it when you want a small project-owned package with configuration and smoke tests; it does not copy the email runtime or provider implementation.

### In-process default

```bash
npx @plughub_/backkit add email --provider resend
```

`add` generates `backend/email/` containing `package.json` (depending on `@plughub_/email` and the selected provider package only), `src/email.ts` (thin glue exporting `createEmailServiceFromEnv`), `.env.example`, `.env` (mode `0600`), `backkit.json`, `tsconfig.json`, `README.md`, and `tests/smoke.test.ts`. It offers to install dependencies using the package manager detected from the nearest lockfile. In a non-interactive shell, pass `--no-install` to scaffold without installing, or `--json` for machine-readable output:

```bash
npx @plughub_/backkit add email --provider resend --no-install
```

There is no HTTP server, Hono dependency, `createServer`, or `dev`/`start` script in the default project.

### Explicit HTTP opt-in

```bash
npx @plughub_/backkit add email --provider smtp --http --no-install
```

`--http` adds `src/app.ts` and `src/main.ts`, plus `@plughub_/email-hono`, `hono`, and `@hono/node-server` dependencies and `dev`/`start` scripts. The generated server binds to loopback `127.0.0.1:8787` by default and adds baseline application-owned guardrails:

| Variable                  | Default           | Behavior                                                                |
| ------------------------- | ----------------- | ----------------------------------------------------------------------- |
| `HOST`                    | `127.0.0.1`       | Non-loopback values print a prominent warning; not supported by default |
| `PORT`                    | `8787`            | Listen port                                                             |
| `MAX_BODY_BYTES`          | `1048576` (1 MiB) | Oversized body gets `413` before JSON parsing/logging                   |
| `REQUEST_TIMEOUT_MS`      | `30000` (30s)     | Exceeded request gets `504`                                             |
| `MAX_CONCURRENT_REQUESTS` | `10`              | Excess concurrent requests get `503`                                    |
| `SHUTDOWN_TIMEOUT_MS`     | `10000` (10s)     | Bounded graceful SIGINT/SIGTERM drain                                   |

The CLI guidance, generated README, `.env.example`, and startup logs warn that these are baseline guardrails, not full security hardening. The generated HTTP server has **no authentication, authorization, sender/tenant policy, rate limiting, or TLS**; SEC-02 remains open. Do not expose it publicly without separate controls.

After generating, install dependencies if needed and run the HTTP scripts from `backend/email`:

```bash
cd backend/email
pnpm install # only if dependencies are not installed yet
pnpm dev    # or npm run dev / yarn dev / bun dev
```

The generated README documents the exact config fields and usage; `backkit.json` records the generator version, capability/provider versions, explicit package ranges, mode, owned files, and timestamp. If registry package metadata is missing or invalid, generation fails clearly with no source-copy fallback.

### Switching providers or regenerating

For Backkit-generated email projects, `--force` backs up the existing `backend/email` to a sibling timestamped backup directory before changing anything, preserving files for review or restoration. An existing `.env` is preserved for the same provider; when switching providers, the old `.env` is saved as `.env.bak` with mode `0600` and a fresh `.env` is generated. Other generated files are regenerated from packages. See the [CLI reference](/docs/cli) and [migration guide](/docs/email-packages-migration).

For direct packages, switch by changing the provider package and config:

```bash
npm uninstall @plughub_/provider-email-resend
npm install @plughub_/provider-email-smtp
```

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-smtp'

const email = createEmailService(loadConfig())
```

Calls to `sendEmail` and `getEmailStatus` do not change. The provider config type and package specifier do. Keep one compatible copy of `@plughub_/email` in your dependency graph so `EmailError`, `isEmailError`, schemas, and types keep shared identity.

## Next

- [Core concepts](/docs/concepts) explains packages, canonical runtime, providers, optional Hono HTTP, Backkit glue, and swapping.
- [Email package migration guide](/docs/email-packages-migration) covers legacy copied-source projects and `createServer` removal.
- [CLI reference](/docs/cli) covers optional Backkit flags, JSON output, backup behavior, and registry discovery.
- [Registry](/docs/registry) lists what ships and how package metadata and distribution work.
- [Troubleshooting](/docs/troubleshooting) lists known problems and fixes.
