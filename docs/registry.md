# Registry

The registry is the catalog behind Plughub's packages and optional Backkit generator. It is a directory in this repository, not a remote service. The CLI bundles a copy of the manifest/config metadata it needs (plus legacy Storage source), while Email packages are built and published from their package directories and provider packages depend on the canonical runtime.

## What is in it

| Capability | Version | Status       | Providers        | Packages                                                                                                                           | Integration                                                                                                                 |
| ---------- | ------- | ------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `email`    | 0.1.0   | experimental | `resend`, `smtp` | `@plughub_/email` (canonical), `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`, optional `@plughub_/email-hono` | Package-first: in-process, plus optional app-owned Hono HTTP via `createEmailApp(service)`; Backkit adds optional thin glue |
| `storage`  | 0.1.0   | experimental | `s3`             | `@plughub_/provider-storage-s3`                                                                                                    | In-process only; package or legacy source-copy Backkit scaffold pending separate migration                                  |

Email's OpenAPI contract describes the HTTP surface implemented by `@plughub_/email-hono` (`POST /emails`, `GET /emails/{id}`, `GET /health`), and its AsyncAPI contract describes intended delivery events. Current providers do not emit those events yet and record only status `sent` in a bounded, TTL-aware, process-local in-memory store by default. Email packages never start an HTTP server on import. The optional `@plughub_/email-hono` package exports only `createEmailApp(service)`; it adds no authentication, authorization, rate limiting, body-size limit, loopback default, or TLS, and SEC-02 remains open. Storage's `openapi.yaml` is a future, non-normative proposal; no storage HTTP server exists, and the implemented API is the in-process service factory (`uploadFile`, `getDownloadUrl`, `deleteFile`, and client cleanup).

Package versions above capability/manifest versions are independent. Check npm and changelogs for currently published versions; the workspace metadata may describe the next release ranges.

## Directory layout

```text
packages/
├── core/                         # @plughub_/core: manifest schemas, parsing, validation
├── email/                        # @plughub_/email: canonical Email runtime + ./provider
└── email-hono/                   # @plughub_/email-hono: optional Hono HTTP adapter

registry/
├── email/
│   ├── capability.yaml           # email packages metadata, contracts, exports
│   ├── openapi.yaml
│   ├── asyncapi.yaml
│   ├── schemas.yaml
│   ├── README.md
│   └── providers/
│       ├── resend/
│       │   ├── provider.yaml
│       │   ├── package.json
│       │   ├── .env.example
│       │   ├── README.md
│       │   ├── CHANGELOG.md
│       │   ├── LICENSE
│       │   ├── tsconfig.json
│       │   ├── src/              # package source: config, transport, compatibility barrel
│       │   └── tests/
│       └── smtp/
│           ├── provider.yaml
│           ├── package.json
│           ├── .env.example
│           ├── docker-compose.yml   # legacy source-copy local dev only; not in npm package or Backkit glue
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
            ├── src/              # copied by legacy Storage scaffold and published as package
            └── tests/
```

The old `registry/email/shared/` directory and its sync script were removed. Shared Email runtime lives once in `packages/email`; provider packages import it as a dependency. The CLI bundle excludes Email `src` directories and has no shared runtime directory.

## `capability.yaml`

The capability manifest is the catalog entry. It records the id, name, version, status, description, contract paths, exports, tags, and optional package metadata:

```yaml
schemaVersion: "1"
kind: capability
id: email
version: 0.1.0
name: Email
description: Send transactional emails from your application.
status: experimental
packages:
  canonical:
    name: "@plughub_/email"
    range: "^0.1.0"
  integrations:
    - id: hono
      mode: http
      package:
        name: "@plughub_/email-hono"
        range: "^0.1.0"
      optional: true
      hostDependencies:
        - name: hono
          range: "^5.0.3"
        - name: "@hono/node-server"
          range: "^2.1.12"
contracts:
  - type: openapi
    path: ./openapi.yaml
  - type: asyncapi
    path: ./asyncapi.yaml
exports:
  - name: sendEmail
    description: Send a single transactional email.
```

`packages` is optional and additive under `schemaVersion: "1"`; manifests without it remain valid. When present, `@plughub_/core` validates package names, semver ranges, integration modes, unique integration ids, optional flags, and unique host dependencies. The capability manifest's `version` tracks the contract independently of package versions and stays `0.1.0` while the Email contract is unchanged. Package names/ranges must align with the workspace and with provider manifests; release metadata validation (`pnpm check:release-metadata`) enforces alignment.

The schema is enforced before the CLI uses a manifest. An invalid manifest is skipped with a warning.

## `provider.yaml`

The provider manifest describes one implementation: which capability it belongs to, whether it is self-hosted or managed, its language, configuration fields, deployment metadata, and optional package metadata. Email provider packages also declare their package identity and canonical dependency range:

```yaml
schemaVersion: "1"
kind: provider
id: resend
capability: email
version: 0.1.0
name: Resend
description: Send emails via Resend's HTTP API.
status: experimental
selfHosted: false
managed: true
language: typescript
packages:
  provider:
    name: "@plughub_/provider-email-resend"
    range: "^0.2.0"
  canonical:
    name: "@plughub_/email"
    range: "^0.1.0"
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
  type: none
  notes: |
    Library-first provider package. No HTTP server starts by default.
```

Configuration fields support `string`, `number`, `boolean`, and `enum`. Each field can be required or optional, can define a default, and can be marked secret. Email provider `deploy.type` is `none`: packages are libraries and do not start a server or ship an HTTP bootstrap. Legacy `contractTest` remains optional for older manifests but is not used by the Email package path; provider packages carry their own tests.

`provider.packages.canonical.range` must equal the capability manifest's canonical range, and `provider.packages.provider.range` must align with the provider package's workspace version and dependency metadata at release time. Backkit uses these fields to generate package dependencies, `backkit.json`, and configuration templates. If metadata is missing or invalid for Email, Backkit fails with `INVALID_REGISTRY_METADATA` instead of copying source as a fallback. The same fields drive setup guidance and configuration validation through `loadConfig()` in provider packages. App-owned HTTP runtime settings such as `HOST`, `PORT`, `MAX_BODY_BYTES`, or `REQUEST_TIMEOUT_MS` are not `provider.yaml` fields or `loadConfig()` configuration; they belong to the optional Backkit `--http` bootstrap or your app's server.

## How a provider reaches a user

Provider directories under `registry/<capability>/providers/<provider>/` are workspace packages. They reach users through two paths, with packages primary:

- **Packages (primary).** Provider packages publish as `@plughub_/provider-<capability>-<provider>` with compiled `dist/` JavaScript and type declarations, `provider.yaml`, `.env.example`, README, changelog, and license. Users install the provider package (and canonical `@plughub_/email` when importing canonical APIs directly) and import its service factory and `loadConfig` in-process. Updates follow normal dependency versions in `package.json` and the lockfile. Email provider packages declare `@plughub_/email` as a dependency and compile/publish that range as a concrete range, never `workspace:`.
- **Optional Backkit glue.** The CLI bundles registry manifests/config metadata (not Email runtime source) and generates a private project (`private: true`, name e.g. `plughub-backend-email-resend`, no publish metadata) that depends on the packages. For Email, generation is thin glue plus config/tests/metadata by default, with explicit `--http` opt-in for an app-owned HTTP bootstrap. Changes to Backkit templates/guidance reach generated projects through new CLI releases; existing projects update their package dependencies via their package manager or regenerate with `--force` after a backup.
- **Legacy source-copy (Storage S3, previously generated Email projects).** Old Email projects and the Storage S3 scaffold copied provider source into `backend/<capability>/`. Those are frozen snapshots, not the ongoing Email runtime path. There is no upgrade command: legacy Email projects migrate manually (see [migration guide](/docs/email-packages-migration)); Storage S3 source-copy remains supported on its legacy path pending a separate migration.

Each provider package version is kept aligned across `package.json`, `provider.yaml`, and `CHANGELOG.md`. Changesets bumps the package version independently (no fixed/linked groups), and `pnpm version-packages` syncs `provider.yaml` from `package.json`. Capability manifest versions track the capability contract independently and may differ from provider package versions; capability/provider package ranges are explicit and validated against workspace package versions in `pnpm check:release-metadata`.

## Add a provider

1. Copy an existing provider directory for the same capability (for Email, start from Resend or SMTP).
2. Update `package.json` with the package name `@plughub_/provider-<capability>-<provider>`, a compatible semver range for the canonical package dependency (`@plughub_/email` for Email), and only provider-specific runtime dependencies. Email providers must not depend on Hono or `@hono/node-server`.
3. Update `provider.yaml` with the new id, name, configuration fields, deployment notes (`deploy.type: none` for library-first Email providers), and `packages` metadata (`provider` and `canonical` names and explicit ranges matching capability metadata).
4. Implement the provider on top of the canonical runtime in `src/`. Keep configuration parsing in the provider, transport calls in the transport, and contract behavior/error identity in the canonical package. Do not copy canonical runtime files. Keep `src/index.ts` a side-effect-free barrel exporting `createEmailService`, `loadConfig`, and explicit compatibility re-exports as applicable; do not export `createServer` or bundle an HTTP bootstrap.
5. If the capability has an optional HTTP integration, keep it in a separate package (for Email, `@plughub_/email-hono`) whose exported factory takes the canonical service and never starts a listener.
6. Add provider tests covering config validation, transport behavior, retries/timeouts/cancellation, error mapping, canonical error identity, and absence of forbidden dependencies/exports. Use fakes/local stubs only; never real credentials.
7. Add a README (including SEC-02 warning when relevant), a changelog entry, and an `.env.example` with placeholders only. Keep `package.json` `files` limited to `dist`, `provider.yaml`, `.env.example`, `README.md`, `CHANGELOG.md`, and `LICENSE` (library packages with README use `dist`, `README.md`, `CHANGELOG.md`, `LICENSE`).
8. Run `node scripts/sync-release-metadata.mjs` to copy the root `LICENSE` and align `provider.yaml` with the package version. Then run `pnpm check:release-metadata`, `pnpm check:packages`, `pnpm check:scaffolds`, and `pnpm check:canonical-email-boundaries` to verify metadata alignment, packed artifacts, consumers, generated projects, and boundaries.

Run the provider's tests with its package name:

```bash
pnpm --filter @plughub_/provider-email-<name> test
```

## Add a capability

1. Create `registry/<id>/`.
2. Write `capability.yaml` and at least one contract document. If the capability is package-first, add optional `packages` metadata naming the canonical package and any integrations.
3. Create `providers/` and scaffold or create the first provider. Keep canonical runtime code in `packages/<capability>` if multiple providers share it.
4. Add validation coverage in `packages/core/src/manifest/schema.test.ts` and `validate.test.ts`.
5. Open an issue or discussion before you write a large capability. Contracts are easier to agree on before the implementation exists.

The [new capability issue template](https://github.com/tobechi-dev/plughub_/issues/new/choose) is the right place to start.

## Quality bar

A provider is ready to merge when:

- its manifest validates, package metadata aligns with workspace versions/ranges, and every declared config field matches what the code reads;
- `src/index.ts` is importable without side effects and exports the service factory and `loadConfig`; explicit compatibility re-exports stay aligned with the canonical runtime;
- the package builds to `dist/` JavaScript and type declarations and packs with concrete ranges (no `workspace:` protocol leakage);
- no HTTP bootstrap, listener, `createServer`, or Hono/`@hono/node-server` dependency leaks into a library-first provider;
- provider tests cover fake/local services and negative cases; shared runtime behavior is tested in the canonical package;
- `.env.example` contains placeholders, never real credentials;
- the README explains local development, library-first usage, optional HTTP integration, SEC-02 warnings, and migration from removed surfaces;
- the changelog records the version and breaking/migration notes;
- the route or API it uses is documented in the capability's contract.

See [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md) for the repository workflow, commit format, and changeset requirements.
