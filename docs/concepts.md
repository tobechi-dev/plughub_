# Core concepts

Plughub has four nouns and two delivery modes. Learn them once and the rest of the documentation reads quickly.

## Capability

A capability is a backend job, named by what it does rather than by the vendor that performs it. `email` sends transactional email. `storage` stores and retrieves files.

Each capability lives in `registry/<id>/` with a `capability.yaml` manifest, one or more contract documents, and a `providers/` directory. The manifest records the capability's version, status, exports, and tags.

## Contract

A contract is the interface your application codes against. Email ships an OpenAPI document for its scaffolded HTTP surface (`POST /emails`, `GET /emails/{id}`, and `GET /health`) and an AsyncAPI document describing intended, not-yet-implemented delivery events. Current email providers implement send-only status tracking: after the provider accepts a message they record it with status `sent` in a process-local status store, and they do not emit lifecycle events or transition records to other statuses. Treat the AsyncAPI document as future work. Storage ships an OpenAPI document that is a future, non-normative proposal for a possible HTTP surface; no storage HTTP server exists, and the implemented API is in-process.

The contract is the seam. It describes request and response shapes, status codes, and error cases without naming a vendor. When a provider implements the contract, it can be replaced by another provider that implements the same contract. Storage's generated TypeScript types and npm package type declarations are the interface for its implemented in-process API.

Email's two providers ship identical contract test suites that run against the HTTP surface. Storage's provider currently ships adapter-level tests for the S3 client. A new provider becomes trustworthy when the same contract suite runs against it.

## Provider

A provider is one implementation of a capability. The registry currently includes:

| Capability | Provider | npm package                       | Runs where                                      |
| ---------- | -------- | --------------------------------- | ----------------------------------------------- |
| Email      | `resend` | `@plughub_/provider-email-resend` | Node process, calls Resend's HTTP API           |
| Email      | `smtp`   | `@plughub_/provider-email-smtp`   | Node process, talks to any SMTP server          |
| Storage    | `s3`     | `@plughub_/provider-storage-s3`   | In-process, talks to any S3-compatible endpoint |

A provider declares its configuration in `provider.yaml`, including which values are required and which are secrets. The CLI uses that manifest to print setup instructions after scaffolding, and each npm package validates the same fields through `loadConfig()`. Runtime-only settings for optional entry points, such as `PORT` for the scaffolded email HTTP server, are read directly by that entry point and are not provider manifest fields.

The email scaffold ships a ready-to-run HTTP server as well as the in-process service. Storage does not ship an HTTP server. Library packages expose library APIs as their public entry points, and importing the email npm packages never starts an HTTP server; their barrel also exports a `createServer(adapter)` Hono app factory if your app wants to mount the routes itself.

## Adapter

Inside a provider, the adapter is the code that translates the contract into the vendor's API. The email providers split this into an adapter, a transport, and a store. The adapter handles contract shapes. The transport talks to Resend or to an SMTP server. The store keeps `EmailRecord` status entries: email adapters record only `sent` after provider acceptance, never update records, and never emit events. The default in-memory store is bounded to 1000 records with a 24-hour TTL, evicts the oldest record first, and is process-local — another service instance or process cannot see its records unless you pass the same store to `createEmailService`, and the scaffolded HTTP server uses its own in-memory store. `createEmailService(config, { store, now })` accepts a custom `EmailStore` implementation and clock.

Adapters are mostly an implementation detail of a provider, though the email packages export `createAdapter`, `createServer`, and the transports for custom wiring. They explain the promise: two providers can look completely different underneath while exposing the same contract to your app.

## Two delivery modes

Every provider is available two ways. Both use the same provider implementation and the same contract.

|               | Scaffold (code generation)                                                                                                                       | Library (npm package)                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Get it        | `npx @plughub_/backkit add <capability> --provider <provider>`                                                                                   | `npm install @plughub_/provider-<capability>-<provider>`                                  |
| Result        | Editable TypeScript source, `package.json`, configuration files, and `backkit.json` in `./backend/<capability>/`                                 | An npm dependency in `node_modules`; no generated directory                               |
| Configuration | `.env` in the generated directory, copied from `.env.example` (email and S3 ship one)                                                            | `loadConfig()` reads `process.env`; load `.env` with your runtime or pass a config object |
| Updates       | Snapshot; `add --force` deletes and regenerates (preserving `.env` for the same provider, backing it up on switch), or remove and scaffold again | Package manager updates through `package.json` and your lockfile                          |

`loadConfig()` reads `process.env` and validates the provider's variables. It does not load a `.env` file automatically. In library mode, run with an env loader (for example `node --env-file=.env app.js`) or pass a config object to the service factory. In scaffold mode, the CLI copies `.env.example` to `.env` when the provider ships one, and the generated email provider `dev` and `start` scripts load it; run them with the package manager detected by the CLI. `dev` runs the TypeScript source through `tsx`, while `start` runs the compiled `dist/main.js`, so build first before using `start`. The same `loadConfig()` caveat applies if you import the generated source from your own process.

## What "swap" means

The contract shapes stay the same. What changes depends on how you consume the provider.

### Scaffold, HTTP service

Run the scaffolded `backend/email` as a process. Your app calls `POST /emails`, reads `GET /emails/:id`, and can call `GET /health` for readiness. The request and response shapes come from the contract. The npm email packages do not start a server or serve these HTTP routes on import; their barrel exports `createServer(adapter)` if you want to mount them yourself.

Swapping providers means regenerating the directory with `add --force` (which removes stale provider files and saves the old `.env` to `.env.bak`) or removing it and scaffolding the other provider, then setting the new environment variables and restarting. The calling code does not change. Status records live in the HTTP service's own process-local in-memory store, so they are lost on restart or when you swap providers. Storage has no HTTP server, so this option is email-only.

### In-process service

Import `createEmailService` or `createStorageService` and call it directly in your app. This avoids running a second process.

You can import from a compiled scaffold (`./backend/email/dist/index.js` or `./backend/storage/dist/index.js` after running the scaffold's build script) or from an npm package (`@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`, or `@plughub_/provider-storage-s3`). Generated source is TypeScript with NodeNext-style `.js` import specifiers; build it to `dist/`, or use a TypeScript runner/build setup that resolves those specifiers to `src/*.ts`. Both forms export the same service factories and `loadConfig`.

- **Scaffold mode:** regenerate `backend/email` with `add --force` for the other provider (or remove the directory and scaffold again), then update the config values. The import path stays `./backend/email/dist/index.js`; rebuild after regenerating.
- **Library mode:** install the other provider package, change the import specifier, and update the environment variables or config object. Your lockfile records the package change.

The service methods stay the same: `sendEmail` and `getEmailStatus` for email, and `uploadFile`, `getDownloadUrl`, `deleteFile`, and cleanup (`close`/`destroy`/`dispose`) for storage. `uploadFile` returns bucket, key, content type, and `etag`/`versionId` when S3 provides them; `getDownloadUrl` accepts per-call expiry options. The provider configuration shape changes: Resend takes `{ apiKey }`, SMTP takes `{ host, port, user, password, secure? }`, and S3 takes `{ endpoint, accessKeyId, secretAccessKey, region?, presignExpiresInSeconds? }`. For email, `getEmailStatus` reads from the provider's store, which is a process-local in-memory store by default; pass a shared `store` option to `createEmailService` if multiple instances or processes need the same status records, or supply your own store implementation for persistence.

Pick the HTTP service when you want the contract to be the only runtime dependency and another process is acceptable. Pick the in-process service, scaffolded or from npm, when you want everything in one Node process.

## What you own

In scaffold mode, the code in `backend/<capability>/` belongs to your project. There is no hosted runtime service in your request path and no required Plughub package to keep installed. You can read every file, change it, commit it, and deploy it with the rest of your app. The generated `package.json` is a private local package (`private: true`, name `plughub-backend-<capability>-<provider>`, version matching the provider manifest), not a publishable npm package; its scripts build, typecheck, test, and (for email) run the service.

Each generated directory includes a `backkit.json` record with the capability, provider, versions, and install time. `init` also writes a project-level `backkit.json` that lists everything it installed; later `add` calls update its `installed` map for the capability while preserving the rest of the file.

There is no upgrade command for scaffolds yet. Updating means passing `--force` to regenerate the directory (or removing it and scaffolding the new version), then reviewing the diff. `--force` preserves `.env` for the same provider and backs it up to `.env.bak` when switching providers; other local edits are discarded. Keep your edits in a separate module if you expect to update often.

In library mode, providers stay in `package.json` and your lockfile as normal dependencies. You can read the implementation in `node_modules` or in this repository, and you update by changing the package version. Because the packages are experimental, pin versions and read the changelog before upgrading.

## Local first

The scaffolded SMTP email directory includes a `docker-compose.yml` that starts Mailpit on your machine; the Resend scaffold does not include one. The SMTP provider's `.env.example` points at it. In library mode, point `SMTP_*` at any SMTP server you run, including a Mailpit instance started separately; neither email npm package includes the compose file. The S3 provider points at any endpoint, including MinIO.

Local development does not require a cloud account. Managed providers are a deployment choice, not a prerequisite.

## Status

Capabilities and providers carry a status: `experimental`, `beta`, or `stable`. Everything in the registry is currently `experimental`, and the published provider packages are experimental too.

Experimental means the contract may change in a minor release. Pin the version you scaffold or install, read the changelog before updating, and treat the generated code or package version as part of your project rather than something that updates itself. Published npm package versions match their provider manifests and changelogs; capability manifest versions track the capability contract independently. Check `npm view <package> version` for the package you installed.
