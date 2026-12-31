# Core concepts

Plughub is package-first with an optional glue generator. Learn the nouns once and the rest of the documentation reads quickly.

## Capability

A capability is a backend job, named by what it does rather than by the vendor that performs it. `email` sends transactional email. `storage` stores and retrieves files.

Each capability lives in `registry/<id>/` with a `capability.yaml` manifest, one or more contract documents, and a `providers/` directory. The manifest records the capability's version, status, exports, tags, and optional package metadata. For email, that metadata names the canonical runtime package and optional integrations such as the Hono HTTP adapter.

## Contract

A contract is the interface your application codes against. Email ships an OpenAPI document for its HTTP surface (`POST /emails`, `GET /emails/{id}`, and `GET /health`) and an AsyncAPI document describing intended, not-yet-implemented delivery events. Current email providers implement send-only status tracking: after the provider accepts a message they record it with status `sent` in a bounded process-local status store, and they do not emit lifecycle events or transition records to other statuses. Treat the AsyncAPI document as future work. Storage ships an OpenAPI document that is a future, non-normative proposal for a possible HTTP surface; no storage HTTP server exists, and the implemented API is in-process.

The contract is the seam. It describes request and response shapes, status codes, and error cases without naming a vendor. Storage's generated TypeScript types and npm package type declarations are the interface for its implemented in-process API.

Email's canonical package ships the shared Zod schemas, types, error class, and store; provider packages run the same shared provider tests for configuration, transport behavior, error mapping, and compatibility. A new provider becomes trustworthy when these shared contracts and tests apply to it.

## Provider and canonical runtime

A provider is one implementation of a capability. The registry currently includes:

| Capability | Provider | Package                           | Runs where                                                                                |
| ---------- | -------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| Email      | `resend` | `@plughub_/provider-email-resend` | Node process, calls Resend's HTTP API through `@plughub_/email`                           |
| Email      | `smtp`   | `@plughub_/provider-email-smtp`   | Node process, talks to an SMTP server through `@plughub_/email`                           |
| Storage    | `s3`     | `@plughub_/provider-storage-s3`   | In-process, talks to an S3-compatible endpoint (legacy source-copy scaffold still exists) |

Email providers are library-first packages that depend on the canonical `@plughub_/email` runtime:

- **`@plughub_/email` root export:** application API (`EmailService`, `createEmailServiceFromTransport`, `EmailStore`, bounded in-memory store helpers, schemas, types, `EmailError`, `isEmailError`). Runtime dependency: `zod` only.
- **`@plughub_/email/provider` export:** provider-authoring API (`createAdapter`, transport contracts, config helpers, neutral reliability helpers including request signals and retries). Same package and version as the root export.
- **Provider packages:** own their configuration schema, `loadConfig`, transport, timeout/retry specifics, and `createEmailService(config, options)`. They keep compatibility re-exports from the canonical package (schemas, errors, store/transport helpers) so existing imports keep working, except for the removed `createServer`. Resend owns private HTTP retry helpers; SMTP defaults to zero retries. Neither provider installs Hono or `@hono/node-server` or starts a server.

A provider declares its configuration in `provider.yaml`, including which values are required and which are secrets. The CLI uses that manifest to generate configuration templates and setup instructions, and each provider package validates the same fields through `loadConfig()` and direct config objects. Provider manifests also carry optional package metadata (`packages.provider` and `packages.canonical`) aligned with the capability manifest.

Capability versions and package versions track independently. The `email` capability manifest stays at `0.1.0` while its contract is unchanged; provider packages carry their own versions and depend on explicit compatible canonical ranges. Check npm and the package changelogs for published versions.

## Optional Hono HTTP adapter

The provider packages never ship an HTTP bootstrap. When your app needs HTTP routes, install the optional `@plughub_/email-hono` package:

```ts
import { createEmailApp } from '@plughub_/email-hono'

const app = createEmailApp(service)
```

`createEmailApp(service)` is service-only: it accepts a canonical `EmailService`, returns a Hono app with `POST /emails`, `GET /emails/:id`, and `GET /health`, and does not accept an adapter union, expose `createServer`, start a listener, read `PORT`, or manage process shutdown. Your app owns `serve()`/`listen()`, host binding, lifecycle, and shutdown.

> **SEC-02 remains open.** The Hono adapter adds **no authentication, authorization, sender/tenant policy, rate limiting, body-size limit, loopback default, or TLS**. It maps errors to `400` (invalid JSON/input), `408` (aborted), `502` (provider rejected/unavailable), `504` (timeout), and `500` (other), and logs sanitized error fields. Do not expose it publicly without your own application or reverse-proxy controls.

## Adapter

Inside a provider, the adapter translates contract shapes into the vendor transport. The canonical runtime owns the adapter orchestration, validation, error creation, retry loop, and status store contract. The store keeps `EmailRecord` status entries: email providers record only `sent` after provider acceptance, never update records, and never emit events. The default in-memory store is bounded to 1000 records with a 24-hour TTL, evicts the oldest record first, and is process-local — another service instance or process cannot see its records unless you pass the same store to `createEmailService`, and an app-owned HTTP server uses its service's store. `createEmailService(config, { store, now })` accepts a custom `EmailStore` implementation and clock.

`EmailError` and `isEmailError` keep `instanceof` semantics. Apps, providers, and `@plughub_/email-hono` share identity when your package manager resolves one compatible `@plughub_/email` copy. Duplicate incompatible copies are a dependency resolution problem: dedupe them or align ranges. Deep imports such as `@plughub_/email/dist/...` are not exported.

## Backkit is optional

Backkit (`@plughub_/backkit`) is an installer and glue generator. It is optional: package installs are the primary way to consume capabilities, and importing packages creates no `backend/` directory.

For email, `backkit add email` reads validated package metadata from the registry and generates thin project-owned glue:

- **Default (`in-process`):** `backend/email/` gets `package.json` declaring `@plughub_/email` and the selected provider package with explicit compatible ranges, `src/email.ts` (thin glue around package exports), `tsconfig.json`, `README.md`, `tests/smoke.test.ts`, `.env.example`, `.env` (mode `0600`), and `backkit.json`. It has no HTTP server, Hono dependency, `createServer`, `dev`/`start` scripts, or copied runtime source.
- **Explicit `--http` opt-in:** adds `src/app.ts` and `src/main.ts` plus `@plughub_/email-hono`, `hono`, and `@hono/node-server` dependencies and HTTP scripts. The bootstrap defaults to loopback `127.0.0.1:8787`, enforces a configurable body cap (default 1 MiB, `413`), request timeout (default 30s, `504`), bounded concurrency (default 10, `503`), and bounded graceful shutdown (default 10s). CLI output, README, `.env.example`, and startup logs explicitly warn that it has no authentication, authorization, sender/tenant policy, rate limiting, or TLS; a non-loopback `HOST` override prints a prominent warning. Baseline guardrails are not full SEC-02 hardening.

`backkit.json` records the generator version, capability and provider versions, package names/ranges, integration mode, generated/owned file list, and timestamp. If package metadata is missing or invalid, generation fails clearly instead of copying source as a fallback. `--force` backs up the existing target to a sibling timestamped backup directory before changing files, preserving user files; `.env` is preserved for the same provider or backed up to `.env.bak` (mode `0600`) on provider switch. Backkit-generated email files are project-owned glue; updates follow package versions in `package.json`, not a copy of the runtime.

**Storage exception:** Storage S3 keeps the legacy source-copy Backkit scaffold (`backend/storage` contains copied provider source, is in-process only, and has no `dev`/`start` scripts) while also offering `@plughub_/provider-storage-s3`. Migrating Storage is a separate follow-up.

## What "swap" means

The contract shapes stay the same. What changes depends on how you consume the capability.

### Packages in-process

Install a provider package and call its `createEmailService` or `createStorageService`. Swap email providers by changing the package specifier, updating environment variables/config, and resolving one compatible `@plughub_/email`. Service method shapes stay the same (`sendEmail`, `getEmailStatus`; storage's upload/download/delete/cleanup). The provider configuration type remains part of the dependency. For custom transports, implement the `Transport`/`OutgoingMail` contract and use `createEmailServiceFromTransport` from `@plughub_/email`.

### App-owned HTTP

When another process or language needs to call email over HTTP, mount `createEmailApp(service)` in an app that owns the listener. Callers use `POST /emails`, `GET /emails/:id`, and `GET /health`; their code does not change when you swap providers. The service, Hono adapter, listener, host binding, shutdown, authentication, rate limits, and TLS remain app-owned responsibilities. Status records stay in the service's store and are lost on restart or provider swap unless you share an `EmailStore`. Storage has no HTTP server in either form.

### Backkit-generated glue

Regenerating with `--force` backs up the old directory, updates package dependencies and generated glue for the other provider, and preserves or backs up `.env` as described above. Generated glue imports public package APIs, so the contract shapes stay the same and the provider configuration shape changes. There is no runtime source copy to merge.

## What you own

With packages, your lockfile and `package.json` own versions and updates. You can read the implementation in `node_modules` or this repository; keep custom logic in your own module around the package APIs. Package versions are independent, so upgrade providers and canonical runtime within their compatible ranges and read changelogs.

With Backkit-generated glue, the generated `backend/email/` files belong to your project; `backkit.json` records what was generated and its package ranges. There is no upgrade command for the glue: update package versions in `package.json`, or regenerate with `--force` (which backs up first) and review the diff. `loadConfig()` still does not auto-load `.env`; generated HTTP scripts pass `--env-file=.env`, while in-process code must load environment variables through your runtime or pass a config object.

Legacy source-copy projects generated before the package migration (including `examples/basic-api/backend/email`) are frozen snapshots. They are not auto-updated; follow the [migration guide](/docs/email-packages-migration).

## Local first

The email packages are local-first: Resend tests use injected HTTP stubs and never need live credentials, and SMTP tests use local fakes. Neither package includes a compose file. Backkit's email glue includes no compose file either; run any SMTP server you want (for example Mailpit or a local container) and point `SMTP_*` at it. Legacy copied-source projects may include their own compose file. The S3 provider points at any endpoint, including MinIO.

Local development does not require a cloud account. Managed providers are a deployment choice, not a prerequisite.

## Status

Capabilities and providers carry a status: `experimental`, `beta`, or `stable`. Everything in the registry is currently `experimental`, and published packages share that status. Experimental means a contract or package API may change in a minor release. Provider packages depend on explicit compatible canonical ranges, so align upgrades and keep a single compatible canonical copy to preserve `EmailError` identity and shared types. Check `npm view <package> version` for the versions currently available.
