# Plughub documentation

Plughub is an open-source, package-first registry of backend capabilities for Node applications. The email capability is delivered as reusable packages: [`@plughub_/email`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email) is the canonical runtime, [`@plughub_/provider-email-resend`](https://github.com/tobechi-dev/plughub_/tree/main/registry/email/providers/resend) and [`@plughub_/provider-email-smtp`](https://github.com/tobechi-dev/plughub_/tree/main/registry/email/providers/smtp) implement it for each vendor, and [`@plughub_/email-hono`](https://github.com/tobechi-dev/plughub_/tree/main/packages/email-hono) is an optional Hono HTTP adapter. Backkit is an optional installer and glue generator, not the runtime.

The registry is small on purpose. Today it ships **email** (Resend, SMTP) and **storage** (S3-compatible). Everything is `experimental`, which means contracts and packages can still change between minor versions. This checkout prepares the package-first email layout for release; check npm for the versions currently published.

## The problem it solves

Adding email or file storage usually means choosing between a backend platform that owns your data path and a pile of integration glue that you have to maintain. Plughub takes a third route: known-good packages with a clear contract to code against, plus optional code generation when you want a few project-owned glue files.

## Packages first, Backkit optional

| Piece                   | What it is                                                                                                                                        | How you get it                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Canonical runtime       | `@plughub_/email`: schemas, errors, bounded in-memory status store, `EmailService`, and the provider-authoring API at `@plughub_/email/provider`  | Install the package directly; provider packages depend on it                                            |
| Provider packages       | `@plughub_/provider-email-resend` and `@plughub_/provider-email-smtp`: configuration, transport, retries, and `createEmailService` / `loadConfig` | Install the provider package; declare canonical explicitly when importing its types, schemas, or errors |
| Optional HTTP adapter   | `@plughub_/email-hono`: `createEmailApp(service): Hono`                                                                                           | Install it plus Hono in an app that owns its own server bootstrap                                       |
| Optional glue generator | Backkit (`@plughub_/backkit`): `backkit add email` writes a thin project using the packages                                                       | Use it only if you want generated project files                                                         |

Backkit's Email generator does not copy capability or provider runtime source. By default `backkit add email --provider resend` generates an in-process project that depends on `@plughub_/email` and the chosen provider package. `backkit add email --provider resend --http` explicitly opts into an app-owned HTTP bootstrap using `@plughub_/email-hono` with loopback-first defaults, a configurable request body cap, request timeout, bounded concurrency, graceful shutdown, and explicit security warnings.

**Storage status:** Storage S3 keeps its existing legacy source-copy Backkit scaffold (in-process only, no HTTP server) and its npm provider package `@plughub_/provider-storage-s3`. Moving Storage to canonical packages is a separate follow-up; it is not part of the Email migration.

## Email security warning (SEC-02 remains open)

`@plughub_/email` and the provider packages start no HTTP server. `@plughub_/email-hono` exports a Hono app factory only: it adds **no authentication, authorization, sender or tenant policy, rate limiting, body-size limit, loopback default, or TLS**, and it does not listen. Backkit's optional `--http` scaffold adds baseline loopback-first defaults and request guardrails, but it is **not production-hardened**. Do not expose an HTTP server publicly without separate application or reverse-proxy authentication, authorization, rate limiting, and TLS controls. SEC-02 remains open and is not resolved by this architecture.

## How it fits together

| Piece             | What it is                                                                                                                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capability        | A backend job such as `email` or `storage`, defined by a contract and described in `registry/<id>/capability.yaml`.                                                                                                                                  |
| Contract          | The OpenAPI document (and, for email, an AsyncAPI document describing intended delivery events) that defines operations. Storage's OpenAPI document is a future, non-normative HTTP proposal; email's AsyncAPI document is future/non-normative too. |
| Provider          | An implementation of a capability, such as Resend, SMTP, or S3. Email providers are package-first and depend on `@plughub_/email`; Storage S3 remains on the legacy source-copy scaffold path and is also published as a provider package.           |
| Adapter           | Provider code that translates contract shapes into a vendor API, or the optional Hono adapter that maps `EmailService` calls to HTTP routes.                                                                                                         |
| Canonical package | The shared capability runtime and public application API (`@plughub_/email`). Providers and apps resolve one compatible copy so `EmailError`, schemas, and service types keep shared identity.                                                       |
| Backkit           | An optional CLI that installs package dependencies and generates project-owned glue/config files. For Email, it generates only thin glue, never a copied runtime.                                                                                    |

`loadConfig()` reads `process.env` and validates the provider's variables. It does not load a `.env` file automatically; use your runtime or framework (for example `node --env-file=.env app.js`) or pass a config object directly. Generated Backkit projects include `.env.example` (and `.env` with mode `0600` on initial generation); load those values yourself or run the generated HTTP scripts, which pass `--env-file=.env`.

## Start here

- [Quickstart](/docs/quickstart): install the packages, send your first email in-process, opt into optional Hono HTTP if needed, and add storage.
- [Core concepts](/docs/concepts): capabilities, contracts, canonical runtime vs providers, the optional Hono adapter, Backkit glue, and what swapping means.
- [Email package migration guide](/docs/email-packages-migration): move a legacy copied-source Email scaffold to the package-first architecture, including `createServer` removal and optional Backkit `--http` behavior.
- [CLI reference](/docs/cli): Backkit commands, flags, JSON output, generated files, backup behavior, and registry discovery.
- [Registry](/docs/registry): what is available, package and manifest metadata, and how to add a provider or capability.
- [Troubleshooting](/docs/troubleshooting): known problems and fixes for packages, optional Backkit glue, and legacy source-copy projects.
- [Community](/docs/community): where to ask and how to contribute.

## Status and support

Plughub is maintained in the open under Apache-2.0. Capabilities stay `experimental` until their contracts and provider tests are stable enough to promise compatibility. Package versions and capability manifest versions track independently; check each package's changelog and npm page for available versions. Provider packages depend on a compatible canonical range rather than a fixed lockstep version.

Ask questions in [GitHub Discussions](https://github.com/tobechi-dev/plughub_/discussions). Report reproducible bugs in [Issues](https://github.com/tobechi-dev/plughub_/issues/new/choose). Read [SECURITY.md](https://github.com/tobechi-dev/plughub_/blob/main/SECURITY.md) before disclosing a vulnerability.
