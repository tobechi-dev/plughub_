# Plughub

> An open-source registry of backend capabilities for Node. Consume each provider two ways: scaffold its TypeScript source into your repository with the `backkit` CLI, or install the same provider as an npm package and import it in-process.

[![CI](https://github.com/tobechi-dev/plughub_/actions/workflows/ci.yml/badge.svg)](https://github.com/tobechi-dev/plughub_/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
[![npm](https://img.shields.io/badge/npm-%40plughub_%2Fbackkit-blue.svg)](https://www.npmjs.com/package/@plughub_/backkit)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**Website and documentation:** https://plughub-navy.vercel.app

## What is this?

Adding email or file storage usually means choosing between a backend platform that owns your data path and a pile of integration glue that you have to maintain. Plughub takes a third route. The registry holds known-good provider implementations, and every provider is available through two delivery modes that share the same code and contracts:

| Delivery mode                  | How you consume it                                                                                                                                                                           | How you update it                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Scaffold** (code generation) | `npx @plughub_/backkit add <capability>` copies editable TypeScript source, `package.json`, configuration files, and a `backkit.json` record into `./backend/<capability>/`.                 | A snapshot. There is no upgrade command; remove the directory (or use `--force`) and scaffold again. |
| **Library** (npm package)      | `npm install @plughub_/provider-<capability>-<provider>` installs the same provider as an npm dependency. Import `createEmailService` or `createStorageService` and `loadConfig` in-process. | Follows `package.json` and your lockfile like any other npm dependency.                              |

In scaffold mode, email can run as an HTTP service or be imported in-process; storage is in-process only. Library packages are imported in-process. Email npm packages also export a `createServer(adapter)` Hono app factory for mounting the routes yourself. `loadConfig()` reads `process.env` and does not load a `.env` file automatically, so provide environment variables through your runtime or framework (for example `node --env-file=.env app.js`) or pass a config object directly.

Capabilities are defined by contracts. Email's two providers run the same shared contract test suite; storage ships adapter tests against the S3 client. Email ships an OpenAPI contract plus an AsyncAPI document describing intended delivery events (not emitted by the current providers yet). Storage's OpenAPI document is a future, non-normative HTTP proposal; no storage HTTP server exists yet, and the implemented storage API is in-process (`createStorageService`).

## Quick start

`@plughub_/backkit@0.1.1` and the current provider packages are published on npm. Node.js 22.11 or newer is required.

### Scaffold (code generation)

```bash
# Interactive setup
npx @plughub_/backkit init

# Or scaffold one capability directly
npx @plughub_/backkit add email --provider resend

# See what the bundled registry contains
npx @plughub_/backkit list
```

`add` writes into `./backend/<capability>`, copies `.env.example` to `.env` when the provider ships one, and offers to install the provider's dependencies using the package manager detected from the nearest lockfile (falling back to `npm`). Email and S3 both ship an `.env.example`. In a non-interactive shell, pass `--no-install` (or `--json`) to skip the install prompt. Configure the values, then start the email provider:

```bash
cd backend/email
pnpm dev # or npm run dev / yarn dev / bun run dev
```

The scaffolded email service implements `POST /emails`, `GET /emails/:id`, and `GET /health` on port `8787` by default (`PORT` is read by the HTTP entry point). The generated source also exports `createEmailService` and `loadConfig` for in-process use; the npm email packages are libraries that never start an HTTP server on import (their barrel also exports `createServer` for mounting routes yourself). Storage exports `createStorageService` and `loadConfig` and does not ship an HTTP server yet.

### Library (npm package)

```bash
npm install @plughub_/provider-email-resend
# or @plughub_/provider-email-smtp
# or @plughub_/provider-storage-s3
```

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())
const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'Sent in-process through the library package.',
})
```

Library installs create no `backend/` directory. `loadConfig()` validates the provider's variables from `process.env`; it does not read `.env` for you. Load environment variables with your runtime or framework (for example `node --env-file=.env app.js`), or pass a config object to `createEmailService` or `createStorageService`. The email and storage packages export the same service factories as the scaffolded source.

## Available capabilities

| Capability  | Version | Status       | Providers        | How it integrates                                                                                                                      |
| :---------- | :------ | :----------- | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| **Email**   | 0.1.0   | experimental | `resend`, `smtp` | Scaffold: HTTP service or in-process. Library: in-process packages `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`. |
| **Storage** | 0.1.0   | experimental | `s3`             | In-process only, as scaffolded source or `@plughub_/provider-storage-s3`. No HTTP server yet.                                          |

Everything in the registry is currently `experimental`, which means a contract can change between minor versions. Provider packages on npm are experimental too. Each provider's package version stays aligned with its `provider.yaml` manifest and changelog; capability manifest versions track the capability contract independently. For scaffolds there is no upgrade command: a scaffold is a snapshot, and updating means removing the generated directory and scaffolding again. For library installs, pin the package version in `package.json` and update deliberately.

## Documentation

The documentation lives in [`docs/`](./docs) and is rendered by the website. Start with:

- [Introduction](./docs/README.md) — the model, both delivery modes, and the problem they solve.
- [Quickstart](./docs/quickstart.md) — scaffold source or install the npm package, then send an email.
- [Core concepts](./docs/concepts.md) — capabilities, contracts, providers, and what swapping means in each mode.
- [CLI reference](./docs/cli.md) — commands, flags, JSON output, registry discovery.
- [Registry](./docs/registry.md) — what ships today, both distribution channels, and how to add to it.
- [Troubleshooting](./docs/troubleshooting.md) — known problems, fixes, and workarounds for scaffold and library usage.
- [Community](./docs/community.md) — where to ask and how to contribute.

AI agents can start from [`/llms.txt`](https://plughub-navy.vercel.app/llms.txt). Every docs page has a copy-as-Markdown action, and the raw files are in `docs/`.

## Repository structure

- `apps/cli` — the `backkit` command-line tool that scaffolds provider source.
- `apps/web` — the landing page, documentation reader, and generated registry browser.
- `packages/core` — shared Zod schemas, manifest parsing, and validation.
- `registry/*` — capability manifests, contracts, and provider implementations; provider directories are also published as `@plughub_/provider-<capability>-<provider>` npm packages.
- `docs/` — Markdown documentation rendered by the site.
- `examples/basic-api` — an Express app used as an integration test.

## Development

```bash
pnpm install
pnpm build
pnpm test
```

The workspace is a pnpm monorepo driven by Turborepo. See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for the full workflow, commit format, and changeset requirements.

## Contributing

Providers and capabilities are the most useful contributions. A provider needs a valid `provider.yaml`, an implementation of the capability contract, contract tests, placeholders-only environment examples, and a README. Keep `src/index.ts` a side-effect-free entry point that exports the library service factory and `loadConfig`, so the same provider works as scaffolded source and as an npm package.

- Ask questions in [Discussions](https://github.com/tobechi-dev/plughub_/discussions).
- Report reproducible bugs with the [bug template](https://github.com/tobechi-dev/plughub_/issues/new/choose).
- Propose a capability or provider before writing a large implementation.
- Read [`SECURITY.md`](./SECURITY.md) before disclosing a vulnerability.

## License

Apache-2.0.
