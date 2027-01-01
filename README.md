# Plughub

> A package-first, open-source registry of backend capabilities for Node. Install the runtime and provider packages directly, or use the optional `backkit` CLI to generate thin project glue. Contracts stay open and provider implementations stay replaceable.

[![CI](https://github.com/tobechi-dev/plughub_/actions/workflows/ci.yml/badge.svg)](https://github.com/tobechi-dev/plughub_/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
[![npm](https://img.shields.io/badge/npm-%40plughub_%2Fbackkit-blue.svg)](https://www.npmjs.com/package/@plughub_/backkit)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**Website and documentation:** https://plughub-navy.vercel.app

## What is this?

Adding email or file storage usually means choosing between a backend platform that owns your data path and a pile of integration glue that you have to maintain. Plughub takes a third route: a registry of known-good package implementations and contracts, with optional code generation when you want project-owned glue.

Email is package-first:

| Piece                   | Package                                                            | What it does                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canonical runtime       | `@plughub_/email`                                                  | Application API from the root (`EmailService`, `createEmailServiceFromTransport`, schemas, `EmailError`, bounded in-memory store) and provider-authoring API from `@plughub_/email/provider` |
| Providers               | `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp` | Depend on `@plughub_/email` with a compatible range; own provider config, transport, and provider-specific retry behavior; export `createEmailService` and `loadConfig`                      |
| Optional HTTP adapter   | `@plughub_/email-hono`                                             | Exports `createEmailApp(service): Hono` — service-only routes, no listener, no lifecycle, no `createServer`                                                                                  |
| Optional installer/glue | `@plughub_/backkit`                                                | Generates thin project glue and config; `add email` defaults to in-process packages, while `--http` explicitly opts into an app-owned HTTP bootstrap with guardrails and warnings            |

Email provider packages never start an HTTP server and do not ship Hono, `@hono/node-server`, `src/main.ts`, `createServer`, or `dev`/`start` scripts. `createEmailApp(service)` accepts a canonical `EmailService` and returns a Hono app; your application owns `serve()`, host/port, shutdown, authentication, and rate limiting.

Capabilities are defined by contracts. Email's providers implement the shared canonical runtime and its tests; Storage currently ships adapter tests against the S3 client. Email ships an OpenAPI contract for the optional HTTP routes (`POST /emails`, `GET /emails/{id}`, `GET /health`) plus an AsyncAPI document describing intended delivery events (not emitted by current providers yet). Storage's OpenAPI document is a future, non-normative HTTP proposal; no storage HTTP server exists, and its implemented API is in-process.

**Storage status:** Storage S3 remains on its legacy Backkit source-copy scaffold path (in-process only, no `dev`/`start`) and its npm provider package `@plughub_/provider-storage-s3`. Migrating Storage to canonical packages is a separate follow-up.

**Security warning (SEC-02 remains open):** `@plughub_/email-hono` adds no authentication, authorization, sender/tenant policy, rate limiting, body-size limit, loopback default, or TLS, and Backkit's optional `--http` scaffold adds baseline loopback-first defaults and request guardrails (1 MiB body cap → `413`, 30s timeout → `504`, 10 concurrent requests → `503`, 10s shutdown) that are **not** full security hardening. Do not expose an HTTP server publicly without separate application or reverse-proxy controls. SEC-02 is not resolved by this architecture.

## Quick start

Node.js 22.11 or newer is required. Package versions in this repository's metadata are release targets until published; check npm (`npm view <package> version`) for currently available versions.

### Packages (primary)

```bash
npm install @plughub_/email @plughub_/provider-email-resend
# or @plughub_/provider-email-smtp
```

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())
const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'Sent in-process through the package.',
})

console.log(result.id, await email.getEmailStatus(result.id))
```

`loadConfig()` validates `process.env` and does not load `.env` automatically; use your runtime (for example `node --env-file=.env app.js`) or pass a config object. The default status store is process-local, bounded to 1000 records with a 24-hour TTL; pass a shared `EmailStore` to `createEmailService` for multi-instance/persistent status. `EmailError`/`isEmailError` keep `instanceof` semantics — keep one compatible `@plughub_/email` copy in your dependency graph.

For optional HTTP, install `@plughub_/email-hono` with Hono (and `@hono/node-server` if serving on Node), mount `createEmailApp(service)`, and own the listener. For a custom transport, implement the `@plughub_/email/provider` interfaces and call `createEmailServiceFromTransport`. See the [quickstart](./docs/quickstart.md) for the full HTTP example and warnings.

### Optional Backkit glue

```bash
# Default: in-process package glue (no copied runtime, no HTTP server)
npx @plughub_/backkit add email --provider resend

# Explicit opt-in: app-owned HTTP bootstrap with guardrails and SEC-02 warnings
npx @plughub_/backkit add email --provider resend --http

# Interactive setup or registry listing
npx @plughub_/backkit init
npx @plughub_/backkit list
```

The default Email scaffold writes `package.json` (`@plughub_/email` + selected provider only), `src/email.ts`, `.env.example`, `.env` (mode `0600`), `backkit.json`, `tsconfig.json`, `README.md`, and `tests/smoke.test.ts`. `--http` adds `src/app.ts`, `src/main.ts`, `@plughub_/email-hono`/`hono`/`@hono/node-server`, and `dev`/`start` scripts. Backkit reads validated package metadata from the registry and fails clearly with `INVALID_REGISTRY_METADATA` if it is missing; there is no source-copy fallback for Email. `--force` backs up the existing target to a sibling timestamped backup first, preserves `.env` for the same provider, and saves `.env.bak` (mode `0600`) when switching providers. In non-interactive shells, pass `--no-install` or `--json`.

Storage's `npx @plughub_/backkit add storage` remains on its legacy source-copy path (copies S3 provider source, in-process only).

### Storage package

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
  console.log(uploaded.etag)
  console.log(await storage.getDownloadUrl('uploads', 'hello.txt', { expiresInSeconds: 600 }))
} finally {
  storage.close()
}
```

`loadConfig()` does not load `.env` for you. Configure `S3_ENDPOINT` (`http://` or `https://`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and optionally `S3_REGION` (default `us-east-1`) and `S3_PRESIGN_EXPIRY_SECONDS` (default `3600`). Storage is in-process only in both package and legacy scaffold form.

## Available capabilities

| Capability  | Version | Status       | Providers        | How it integrates                                                                                                                                                     |
| :---------- | :------ | :----------- | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Email**   | 0.1.0   | experimental | `resend`, `smtp` | Package-first: `@plughub_/email` + provider packages, optional `@plughub_/email-hono` for app-owned HTTP; optional Backkit glue (in-process default, `--http` opt-in) |
| **Storage** | 0.1.0   | experimental | `s3`             | In-process only via `@plughub_/provider-storage-s3` or legacy source-copy Backkit scaffold; no HTTP server yet                                                        |

Everything in the registry is currently `experimental`; contracts and package APIs can change between minor versions. Package versions are independent (no fixed/locked groups), and provider packages depend on explicit compatible canonical ranges. Pin package versions in `package.json` and read changelogs before updating. Capability manifest versions track the contract separately from package versions. For legacy copied-source Email projects, see the [Email packages migration guide](./docs/email-packages-migration.md).

## Documentation

The documentation lives in [`docs/`](./docs) and is rendered by the website. Start with:

- [Introduction](./docs/README.md) — package-first model, optional Backkit, security warnings, and how the pieces fit together.
- [Quickstart](./docs/quickstart.md) — install packages, send an email, opt into optional Hono HTTP, and add storage.
- [Core concepts](./docs/concepts.md) — capabilities, contracts, canonical runtime vs providers, optional Hono, Backkit glue, and swapping.
- [Email package migration guide](./docs/email-packages-migration.md) — move legacy copied-source projects to packages, handle `createServer` removal, and understand Backkit backups/HTTP opt-in.
- [CLI reference](./docs/cli.md) — optional Backkit commands, `--http`, metadata/backup behavior, JSON output, registry discovery.
- [Registry](./docs/registry.md) — what ships, package/manifest metadata, independent versioning, and how to add a provider or capability.
- [Troubleshooting](./docs/troubleshooting.md) — known problems and fixes for packages, generated glue, and legacy projects.
- [Community](./docs/community.md) — where to ask and how to contribute.

AI agents can start from [`/llms.txt`](https://plughub-navy.vercel.app/llms.txt). Every docs page has a copy-as-Markdown action, and the raw files are in `docs/`.

## Repository structure

- `apps/cli` — the optional `backkit` CLI that generates thin glue and installs/declares package dependencies.
- `apps/web` — the landing page, documentation reader, and generated registry browser.
- `packages/core` — shared Zod manifest schemas (including optional package/integration metadata), parsing, and validation.
- `packages/email` — canonical `@plughub_/email` runtime (root application API + `./provider` authoring API).
- `packages/email-hono` — optional `@plughub_/email-hono` Hono adapter (`createEmailApp(service)`).
- `registry/*` — capability manifests, contracts, and provider package implementations; provider directories publish as `@plughub_/provider-<capability>-<provider>`.
- `docs/` — Markdown documentation rendered by the site.
- `examples/basic-api` — an Express integration example; its `backend/email` is a frozen legacy source-copy snapshot.

## Development

```bash
pnpm install
pnpm build
pnpm test
```

The workspace is a pnpm monorepo driven by Turborepo. Verification includes `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm check:release-metadata`, `pnpm check:packages`, `pnpm check:scaffolds`, and `pnpm check:canonical-email-boundaries`. See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for the full workflow, commit format, and changeset requirements. Do not publish packages or deploy the site from a feature branch without release approval.

## Contributing

Providers and capabilities are the most useful contributions. An Email provider needs valid `provider.yaml` package/config metadata, a canonical `@plughub_/email` dependency, a side-effect-free package entry point exporting `createEmailService` and `loadConfig`, tests for config/transport/retries/error identity, placeholders-only `.env.example`, a README with SEC-02 warnings, and no copied runtime or `createServer`. Optional HTTP routes belong in `@plughub_/email-hono`, not in provider packages.

- Ask questions in [Discussions](https://github.com/tobechi-dev/plughub_/discussions).
- Report reproducible bugs with the [bug template](https://github.com/tobechi-dev/plughub_/issues/new/choose).
- Propose a capability or provider before writing a large implementation.
- Read [`SECURITY.md`](./SECURITY.md) before disclosing a vulnerability.

## License

Apache-2.0.
