# Registry

The registry is the catalog behind both delivery paths. It is a directory in this repository, not a remote service. The CLI bundles a copy when it is published, which is why `npx @plughub_/backkit` works in any project. Each provider directory is also the source for the npm package with the same implementation.

## What is in it

| Capability | Version | Status       | Providers        | npm packages                                                       | Integration                                                |
| ---------- | ------- | ------------ | ---------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `email`    | 0.1.0   | experimental | `resend`, `smtp` | `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp` | Scaffold: HTTP service or in-process. Library: in-process. |
| `storage`  | 0.1.0   | experimental | `s3`             | `@plughub_/provider-storage-s3`                                    | In-process only, scaffold or library.                      |

Email has an OpenAPI contract for its scaffolded HTTP surface: `POST /emails`, `GET /emails/{id}`, and `GET /health`, plus an AsyncAPI contract describing intended delivery events. The current providers do not emit those events yet and only record status `sent` in a bounded, TTL-aware, process-local in-memory status store by default. The npm email packages never start an HTTP server on import; their barrel also exports a `createServer(adapter)` Hono app factory for mounting routes yourself. Storage's `openapi.yaml` is a future, non-normative proposal for a potential HTTP surface; no storage HTTP server exists, and the implemented API is the in-process service factory (`uploadFile`, `getDownloadUrl`, `deleteFile`, and client cleanup).

## Directory layout

```text
registry/
├── email/
│   ├── capability.yaml
│   ├── openapi.yaml
│   ├── asyncapi.yaml
│   ├── schemas.yaml
│   ├── README.md
│   ├── shared/                  # shared email runtime, synced into both providers
│   └── providers/
│       ├── resend/
│       │   ├── provider.yaml
│       │   ├── package.json
│       │   ├── .env.example
│       │   ├── README.md
│       │   ├── CHANGELOG.md
│       │   ├── LICENSE
│       │   ├── tsconfig.json
│       │   ├── src/
│       │   └── tests/
│       └── smtp/
│           ├── provider.yaml
│           ├── package.json
│           ├── .env.example
│           ├── docker-compose.yml
│           ├── README.md
│           ├── CHANGELOG.md
│           ├── LICENSE
│           ├── tsconfig.json
│           ├── src/
│           └── tests/
└── storage/
    ├── capability.yaml
    ├── openapi.yaml
    ├── README.md
    └── providers/
        └── s3/
            ├── provider.yaml
            ├── package.json
            ├── .env.example
            ├── README.md
            ├── CHANGELOG.md
            ├── LICENSE
            ├── tsconfig.json
            ├── src/
            └── tests/
```

## `capability.yaml`

The capability manifest is the catalog entry. It records the id, name, version, status, description, contract paths, exports, and tags.

```yaml
schemaVersion: "1"
kind: capability
id: email
version: 0.1.0
name: Email
description: Send transactional emails from your application.
status: experimental
contracts:
  - type: openapi
    path: ./openapi.yaml
  - type: asyncapi
    path: ./asyncapi.yaml
exports:
  - name: sendEmail
    description: Send a single transactional email.
```

The schema is enforced by `@plughub_/core` before the CLI uses a manifest. An invalid manifest is skipped with a warning.

## `provider.yaml`

The provider manifest describes one implementation: which capability it belongs to, whether it is self-hosted or managed, its language, its configuration fields, how it deploys, and — when it declares one — where its contract test lives.

```yaml
schemaVersion: "1"
kind: provider
id: resend
capability: email
version: 0.0.1
name: Resend
description: Send emails via Resend's HTTP API.
status: experimental
selfHosted: false
managed: true
language: typescript
config:
  RESEND_API_KEY:
    type: string
    required: true
    description: Resend API key.
    secret: true
  RESEND_TIMEOUT_MS:
    type: number
    required: false
    description: Request timeout in milliseconds (1-300000).
    default: 10000
  RESEND_MAX_RETRIES:
    type: number
    required: false
    description: Maximum retry attempts for transient failures (0-5).
    default: 2
  RESEND_RETRY_BASE_DELAY_MS:
    type: number
    required: false
    description: Base retry backoff in milliseconds (0-60000).
    default: 200
deploy:
  type: process
contractTest: ./tests/contract.test.ts
```

Configuration fields support `string`, `number`, `boolean`, and `enum`. Each field can be required or optional, can define a default, and can be marked secret. The CLI prints these fields after scaffolding, which is how a new user learns what to set. Providers that ship an `.env.example` (email and S3 do) get a matching `.env` when scaffolded; library installs never create `.env`. The same fields are what a provider's `loadConfig()` validates from `process.env` when imported as a library. Runtime-only settings for optional entry points, such as `PORT` for the scaffolded email HTTP service, are read directly by that entry point and are not `provider.yaml` fields or `loadConfig()` configuration.

## How a provider reaches a user

Provider directories are workspace packages. They reach users through two channels:

- **Scaffold (code generation).** The CLI build copies the registry into `dist/registry`, and the published CLI ships that copy. `backkit add` copies files from that bundled registry into your project and rewrites the generated `package.json` into a private local package (`private: true`, name `plughub-backend-<capability>-<provider>`, no publish metadata). Changes reach CLI users when a new CLI version is released, and the scaffold is a snapshot with no upgrade command.
- **Library (npm package).** Provider packages are published to npm under `@plughub_/provider-<capability>-<provider>` with compiled `dist/` JavaScript and type declarations. Users install the package and import its service factory and `loadConfig` in-process. Updates follow normal dependency versions in `package.json` and the lockfile.

Both channels use the same provider source in `registry/<capability>/providers/<provider>/`. The npm package is not a remote service; it runs the provider implementation inside the user's process.

Each provider package version is kept aligned across `package.json`, `provider.yaml`, and `CHANGELOG.md`. Changesets bumps the package version, and `pnpm version-packages` syncs `provider.yaml` from `package.json`; CI checks the alignment. Capability manifest versions track the capability contract independently and may differ from provider package versions.

## Add a provider

1. Copy an existing provider directory for the same capability.
2. Update `package.json` with the package name `@plughub_/provider-<capability>-<provider>`.
3. Update `provider.yaml` with the new id, name, configuration fields, and deployment notes.
4. Implement the contract in `src/`. Keep the adapter boundary: contract shapes in the adapter, vendor calls in the transport. Keep `src/index.ts` a side-effect-free barrel that exports the library service factory and `loadConfig`, so the package can be imported without starting a server. If the provider has an HTTP server, put its entry point in a separate file such as `src/main.ts` and expose only the library barrel in `exports`.
5. Add contract tests that run the shared suite against the new provider with external services mocked.
6. Add a README, a changelog entry, and an `.env.example` with placeholders only. Keep `package.json` `files` limited to `dist`, `provider.yaml`, `.env.example`, `README.md`, `CHANGELOG.md`, and `LICENSE`.
7. Run `node scripts/sync-release-metadata.mjs` to copy the root `LICENSE` and align `provider.yaml` with the package version. Then run `pnpm check:release-metadata` and `pnpm check:packages` to verify the packed artifact includes `dist/index.js`, type declarations, and the declared files.

Run the provider's tests with its package name:

```bash
pnpm --filter @plughub_/provider-email-<name> test
```

## Add a capability

1. Create `registry/<id>/`.
2. Write `capability.yaml` and at least one contract document.
3. Create `providers/` and scaffold the first provider.
4. Add validation coverage in `packages/core/src/registry/validate.test.ts`.
5. Open an issue or discussion before you write a large capability. Contracts are easier to agree on before the implementation exists.

The [new capability issue template](https://github.com/tobechi-dev/plughub_/issues/new/choose) is the right place to start.

## Quality bar

A provider is ready to merge when:

- its manifest validates and every declared config field matches what the code reads;
- `src/index.ts` is importable without side effects and exports the service factory and `loadConfig`;
- the package builds to `dist/` JavaScript and type declarations for npm;
- HTTP entry points, when present, are separate from the library barrel;
- contract tests pass against a fake or local service;
- `.env.example` contains placeholders, never real credentials;
- the README explains local development and production configuration;
- the changelog records the first version;
- the route or API it uses is documented in the capability's contract.

See [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md) for the repository workflow, commit format, and changeset requirements.
