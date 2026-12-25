# Plughub documentation

Plughub is an open-source registry of backend capabilities for Node applications. Every capability and provider is available through two delivery modes: the `backkit` CLI scaffolds its TypeScript source into `./backend/<capability>/`, or you install the same provider as an npm package and import it in-process. Both paths share the same provider code and contracts.

The registry is small on purpose. Today it ships **email** (Resend, SMTP) and **storage** (S3-compatible). Both capabilities and the published provider packages are `experimental`, which means their contracts can still change between minor versions.

## The problem it solves

Adding email or file storage usually means choosing between a backend platform that owns your data path and a pile of integration glue that you have to maintain. Plughub takes a third route: a known-good implementation, a contract to code against, and a choice between editable source and a versioned package.

## Two delivery modes

|               | Scaffold (code generation)                                                                                                                                        | Library (npm package)                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Get it        | `npx @plughub_/backkit add <capability> --provider <provider>`                                                                                                    | `npm install @plughub_/provider-<capability>-<provider>`                                                             |
| What you get  | Editable TypeScript source, a private local `package.json` with build/test scripts, configuration files, and a `backkit.json` record in `./backend/<capability>/` | The same provider as an npm dependency, with `createEmailService` or `createStorageService` and `loadConfig` exports |
| Where it runs | Email: HTTP service or in-process import. Storage: in-process only.                                                                                               | In-process import                                                                                                    |
| Configuration | A `.env` file in the generated directory copied from the provider's `.env.example` (email and S3 ship one)                                                        | `loadConfig()` reads `process.env`; load `.env` with your runtime or pass a config object                            |
| Updates       | Snapshot with no upgrade command; `add --force` deletes and regenerates (backing up a switched provider's `.env` to `.env.bak`), or remove and scaffold again     | Follows `package.json` and your lockfile like any other npm dependency                                               |

The published provider packages are `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`, and `@plughub_/provider-storage-s3`. Check `npm view <package> version` for the published version of a package; each provider package version matches its `provider.yaml` and changelog, while capability manifest versions track the capability contract separately.

## How it fits together

| Piece      | What it is                                                                                                                                                                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capability | A backend job such as `email` or `storage`, defined by a contract.                                                                                                                                                                                       |
| Contract   | The OpenAPI document (and, for email, an AsyncAPI document describing intended delivery events) that defines the operations. Storage's OpenAPI document is a future, non-normative HTTP proposal; email's AsyncAPI document is future/non-normative too. |
| Provider   | An implementation of a capability, such as Resend, SMTP, or S3. It can be scaffolded or installed from npm.                                                                                                                                              |
| Adapter    | The provider code that translates the contract into a vendor API.                                                                                                                                                                                        |

In scaffold mode, `backkit` copies the provider into `backend/<capability>/`. The result is plain source: the provider's implementation, its `package.json` and configuration files, and a `backkit.json` record of what was installed.

Email and S3 both ship an `.env.example`, so the CLI copies it to `.env` for you; edit that file in the generated directory. Library installs copy nothing and never create a `.env`; make the provider's variables available in `process.env` through your runtime (for example `node --env-file=.env app.js`), or pass a config object directly to the service factory.

The generated email source can run as an HTTP service (the scaffolded `src/main.ts`) or be imported in-process; storage is in-process only. The npm provider packages expose library APIs as their public entry points, and importing them never starts an HTTP server; the email packages also export a `createServer(adapter)` Hono app factory for mounting the routes yourself. An app that calls the generated HTTP service depends on the contract shapes. An app that imports `createEmailService` or `createStorageService` also depends on that provider's configuration type, whether it imports a built scaffold from `./backend/<capability>/dist/index.js` or an npm package. Generated source is TypeScript with NodeNext-style `.js` specifiers; build it to `dist/`, or use a TypeScript runner/build setup that resolves those specifiers to `src/*.ts`. The [core concepts](/docs/concepts) page compares the modes and explains what swapping providers changes.

## Start here

- [Quickstart](/docs/quickstart): scaffold the source or install the provider package, then send your first email.
- [Core concepts](/docs/concepts): capabilities, contracts, providers, and what swapping means in each mode.
- [CLI reference](/docs/cli): every command and flag for the scaffold path.
- [Registry](/docs/registry): what is available, both distribution channels, and how to add to it.
- [Troubleshooting](/docs/troubleshooting): known problems and their fixes for scaffolds and packages.
- [Community](/docs/community): where to ask and how to contribute.

## Status and support

Plughub is maintained in the open under Apache-2.0. Capabilities stay `experimental` until their contracts and provider tests are stable enough to promise compatibility. Published provider packages share that status.

Ask questions in [GitHub Discussions](https://github.com/tobechi-dev/plughub_/discussions). Report reproducible bugs in [Issues](https://github.com/tobechi-dev/plughub_/issues/new/choose). Read [SECURITY.md](https://github.com/tobechi-dev/plughub_/blob/main/SECURITY.md) before disclosing a vulnerability.
