# Troubleshooting

Known problems, why they happen, and what to do about them. If your problem is not here, search [Discussions](https://github.com/tobechi-dev/plughub_/discussions) and then open an [issue](https://github.com/tobechi-dev/plughub_/issues/new/choose).

## The CLI cannot find a registry

This affects Backkit commands only; installed packages do not read the registry at runtime.

```text
error: could not find a registry.
```

`backkit` looks for `BACKKIT_REGISTRY`, then walks up from the current directory looking for a `registry/` folder, then falls back to the registry bundled in the installed package.

If `BACKKIT_REGISTRY` is set but does not point to a valid registry, the command exits without falling back. With `--json`, the error code is `INVALID_REGISTRY`; without it, the output is:

```text
error: BACKKIT_REGISTRY is not a valid registry: /nonexistent
Set BACKKIT_REGISTRY to a directory containing at least one <capability>/capability.yaml file, or unset it.
```

Unset the variable or point it at a real registry:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry npx @plughub_/backkit list
```

If you installed from npm and did not set `BACKKIT_REGISTRY`, reinstall the package. If you are running from a checkout, run the command inside the repository or point the variable at the registry.

## Email generation fails with `INVALID_REGISTRY_METADATA`

Backkit's Email generator is package-based and requires validated `packages` metadata in `registry/email/capability.yaml` and the selected provider's `provider.yaml`. It fails clearly instead of copying provider source as a fallback when metadata is missing or invalid—for example:

- the capability or provider manifest has no `packages` block;
- a package name is not a valid `@plughub_/` name;
- a range is missing, has surrounding whitespace, is not valid semver, or uses `workspace:`;
- provider canonical package/range does not match the capability canonical package/range;
- `--http` is used but no HTTP integration (such as `hono`) is declared, or required host dependencies (`hono`, `@hono/node-server`) are missing;
- integration ids are duplicated or invalid.

Use the repository registry with valid metadata or fix the manifest. Backkit does not fall back to source-copy generation for Email. `--http` is Email-only; Storage rejects it with `INVALID_ARGUMENT`.

## `backkit init` requires an interactive terminal

```text
error: `backkit init` requires an interactive terminal.
Use `backkit add <capability> --provider <id>` for non-interactive setup.
```

`init` is an interactive wizard and needs a TTY on stdin and stdout. In a non-interactive shell it exits `1` before creating any files. Use `add` with explicit flags instead:

```bash
npx @plughub_/backkit add email --provider resend --no-install
```

Use `--no-install` or `--json` so `add` does not try to prompt for dependency installation. Without either flag, a non-TTY `add` also exits `1` before writing files (code `NON_INTERACTIVE` with `--json`):

```text
error: cannot prompt to install dependencies in a non-interactive shell.
Re-run with --no-install to scaffold without installing, or --json for machine-readable output.
```

## The target directory already exists

```text
error: /path/to/project/backend/email already exists.
Remove it first, or re-run with --force to overwrite.
```

Backkit will not write into an existing directory by default.

For Email, `--force` is backup-first. It copies the existing `backend/email` to a sibling timestamped backup (for example `backend/email.backup-2026-01-01T000000Z`) with mode `0700` before replacing anything. If the backup fails, the command fails with `BACKUP_FAILED` and leaves the existing directory unchanged. Restore by removing the regenerated directory and copying/moving the backup back to `backend/email`.

```bash
npx @plughub_/backkit add email --provider smtp --force
```

- Same provider: `.env` is preserved as-is. Rebuilding generated glue does not discard your existing environment file.
- Different provider: the old `.env` is saved to `.env.bak` with mode `0600` in the generated directory, and a fresh `.env` is generated from the new provider metadata. Copy values you need from `.env.bak` into `.env` and remove `.env.bak` when done.
- Other local files remain in the sibling backup for review; they are not kept in the regenerated directory. Review the backup before deleting it.

For Storage's legacy source-copy scaffold, `--force` regenerates the copied directory; existing `.env` is preserved for the same provider or backed up to `.env.bak` (`0600`) on switch, and other local edits are discarded. Commit or copy them first.

## A capability has more than one provider

```text
error: capability "email" has multiple providers.
specify one with --provider <id>
available: resend, smtp
```

Pass the provider explicitly:

```bash
npx @plughub_/backkit add email --provider resend
```

`backkit list` shows the valid ids.

## Environment variables are missing

`loadConfig()` reads `process.env` and does not load a `.env` file automatically. If it throws an `Invalid Resend configuration`, `Invalid SMTP configuration`, or `Invalid S3 configuration` error, the provider's variables were not present when the factory ran.

Provide them through your runtime or framework. For example, run your app with Node's env-file flag:

```bash
node --env-file=.env app.js
```

Or pass a config object directly to `createEmailService` or `createStorageService`:

```ts
const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
```

Generated Backkit Email projects contain `.env` (mode `0600`) and `.env.example`. The generated HTTP scripts (`--http` only) pass `--env-file=.env`; in-process glue does not load `.env` for you, so load it in your app or call `createEmailServiceFromEnv(env)` with your own environment object. Storage's legacy source-copy scaffold has no runtime server scripts, so load its variables in your app.

## The generated package is missing, or I expected copied source

Packages are primary: installing `@plughub_/email`, `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`, or `@plughub_/email-hono` creates no `backend/` directory and never starts a server. Import the package APIs in-process, or mount `createEmailApp(service)` in an app-owned Hono server.

Backkit Email glue is optional and contains no copied runtime. A default `backkit add email` project contains only `src/email.ts` plus config/tests/metadata; `--http` adds `src/app.ts` and `src/main.ts`. If you have an old `backend/email` with copied `shared`/provider runtime (`src/adapter.ts`, `src/schemas.ts`, `src/main.ts`, `createServer`, etc.), that is a legacy snapshot; see the [migration guide](/docs/email-packages-migration).

## Package import fails: deep imports, missing dependencies, or duplicate `EmailError` identity

- **Deep imports fail:** `@plughub_/email` exports only `.` (application API) and `./provider` (provider-authoring API), plus `./package.json`. `@plughub_/email-hono` exports only `.` and `./package.json`. Imports like `@plughub_/email/dist/index.js` or `@plughub_/email-hono/dist/app.js` are intentionally rejected by the `exports` map. Import the documented entry points.
- **Missing/incompatible canonical dependency:** install `@plughub_/email` explicitly if you import canonical schemas, errors, or store APIs, and make sure the provider package and Hono adapter resolve a compatible `@plughub_/email` version. Providers declare a compatible range rather than requiring a vendored copy. Check your package manager's duplicate resolution (`pnpm why @plughub_/email`, `npm ls @plughub_/email`) and align ranges or use your package manager's override/dedupe to resolve one compatible copy.
- **`instanceof EmailError` / `isEmailError` returns false across packages:** error identity requires one resolved copy of `@plughub_/email`. The canonical package keeps `instanceof` semantics unchanged (no structural fallback). Duplicate incompatible copies (for example one provider resolved against a separate old canonical version) produce distinct classes. Resolve a single compatible version in your lockfile; providers and `@plughub_/email-hono` re-export the canonical class so they match when they share that copy.
- **`createServer` is not exported:** provider `createServer(adapter)` was removed in the package migration. Import `createEmailService` from the provider package and `createEmailApp` from `@plughub_/email-hono`; mount the returned Hono app in your own server. The adapter is service-only and does not listen. No deprecated alias exists.

## `@plughub_/email-hono` routes: HTTP behavior and SEC-02 warnings

`createEmailApp(service)` exports a Hono app with `GET /health`, `POST /emails` (`202`), and `GET /emails/:id`. Error mapping is `400` for invalid JSON/input, `408` for aborted requests, `502` for provider rejected/unavailable, `504` for provider timeout, and `500` for other failures. Server logs contain only error code and provider status.

> **SEC-02 remains open.** The adapter adds no authentication, authorization, sender/tenant policy, rate limiting, body-size limit, loopback default, or TLS, and starts no listener. It is not a production-hardened public gateway. Add authentication, authorization/tenant controls, rate limiting, request size limits, and TLS in your app or reverse proxy before exposing it.

Backkit's explicit `--http` scaffold adds an app-owned `serve` bootstrap with loopback `127.0.0.1` default, `413` body cap (default 1 MiB), `504` request timeout (default 30s), `503` concurrency bound (default 10), and bounded graceful shutdown (default 10s). These are baseline DoS guardrails, not full security hardening. A non-loopback `HOST` override prints a prominent warning. If you only need in-process email, regenerate without `--http` (or remove the HTTP files/scripts) and do not depend on Hono.

## Backkit backup or `.env` questions

- **Where is the backup?** Next to the target, e.g. `backend/email.backup-<timestamp>` (plus a suffix if the name exists), with mode `0700`. It contains the previous directory as-is, including user files.
- **How do I restore?** Remove the regenerated `backend/email` and copy/move the backup directory back to `backend/email`. Restore and verify before deleting any backup.
- **Why is my `.env` missing after switching providers?** On provider switch, the old `.env` is saved as `.env.bak` (`0600`) and a fresh `.env` is generated for the new provider. Merge your values from `.env.bak` into `.env`, then remove `.env.bak`. On the same provider, `.env` is preserved.
- **Backup failed:** the command exits with `BACKUP_FAILED` and no files are changed. Check disk space and permissions for the parent of `backend/<capability>`.
- **Root metadata update failed:** if `backkit.json` cannot be updated after generation, `add` exits with `METADATA_WRITE_FAILED` and rolls back the target. For `--force`, the previous target contents are restored from the backup (which is retained); for a new target, the generated directory is removed. Check permissions or filesystem state for root `backkit.json` and re-run.

## Which provider package version am I using?

Check `package.json` and your lockfile, or query npm:

```bash
npm view <package> version
```

Each provider package version is aligned with its `provider.yaml` and changelog; capability manifest versions track the capability contract independently and may differ. Provider packages depend on explicit compatible `@plughub_/email` ranges. The version in your lockfile is the code your app runs. Because packages are experimental, pin versions, keep a single compatible canonical copy, and read the changelog before updating. Do not assume a version shown in repository metadata is published until `npm view` reports it.

## Dependencies were not installed

Dependencies install in the generated project directory, not at the project root. If the install failed, or you used `--no-install` or `--json`, run the install in `backend/<capability>` with your package manager:

```bash
cd backend/email
npm install
```

Use `pnpm install`, `yarn install`, or `bun install` if that is your package manager. `backkit` detects the package manager from the nearest lockfile (`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lockb`, or `bun.lock`) walking up from the current directory, falling back to `npm`.

Generated Email glue has `build`, `typecheck`, and `test` scripts. Only `--http` projects add `dev` (`tsx watch --env-file=.env src/main.ts`) and `start` (`node --env-file=.env dist/main.js`); run `build` before `start`. Storage's legacy source-copy scaffold has `build`, `typecheck`, and `test` only.

## The CLI printed a different package manager than I use

The setup guidance uses the package manager `backkit` detected from the nearest lockfile walking up from the directory where you ran the command. If no lockfile was found in the current directory or any parent, it falls back to `npm`. Run the command from inside your project or add the lockfile at the project root if detection picked the wrong one.

The commands map to:

| Package manager | Run command                |
| --------------- | -------------------------- |
| pnpm            | `pnpm dev` / `pnpm test`   |
| npm             | `npm run dev` / `npm test` |
| yarn            | `yarn dev` / `yarn test`   |
| bun             | `bun run dev` / `bun test` |

Run project scripts from `backend/<capability>`, where the generated `package.json` lives. In-process Email glue and Storage have no `dev` script; the CLI prints in-process usage instead.

## SMTP messages do not arrive

The email packages and current Backkit-generated projects do not include a compose file. Point `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_SECURE` at an SMTP server you run (for example Mailpit via `docker run` or your own compose file). Older legacy copied-source projects may include a `docker-compose.yml` that starts Mailpit on port `1025` and serves its web UI at http://localhost:8025; the npm packages never include that file.

Check that `SMTP_*` values match the mail server actually running and that firewall/port mappings allow the connection. `SMTP_SECURE` enables implicit TLS; use `SMTP_REQUIRE_TLS=true` for STARTTLS on non-implicit-TLS connections.

## Resend returns an authorization or sender error

The Resend provider reads `RESEND_API_KEY` from the environment (`loadConfig()` reads `process.env`; generated HTTP scripts pass `--env-file=.env`). A key that works in the dashboard can still fail if:

- the `from` address is not on a verified domain;
- the account is on the free tier, which restricts the sender and recipient addresses.

The example app uses `onboarding@resend.dev`, the address Resend allows on the free tier. Verify a domain in Resend before sending from your own. If you use packages, confirm your app loaded `.env` before calling `loadConfig()`, or pass `{ apiKey }` directly to `createEmailService`. Never use real credentials in tests; the provider tests use local HTTP stubs and placeholders.

## Storage fails with `Invalid S3 configuration`

`S3_ENDPOINT` must be a complete URL, including the scheme:

```dotenv
S3_ENDPOINT=http://localhost:9000
```

The S3 provider validates the endpoint (`http://` or `https://` only), access key, secret, region, and presign expiry before it creates a client. Validation errors name the corresponding `S3_*` variable. Check that the bucket exists and that the credentials have permission for the operation you are calling. If you create a service directly, validation still runs at construction.

Configure `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optionally `S3_REGION`, and optionally `S3_PRESIGN_EXPIRY_SECONDS`:

```dotenv
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY_ID=minio
S3_SECRET_ACCESS_KEY=minio-secret
S3_REGION=us-east-1
S3_PRESIGN_EXPIRY_SECONDS=3600
```

`createStorageService(loadConfig())` reads those values from `process.env`. If you pass a config object directly, the same validation applies. Make sure your runtime loaded `.env` before calling `loadConfig()`. Storage's legacy source-copy scaffold copies `.env.example` to `backend/storage/.env` (`0600`); the npm package includes `.env.example` but creates no files on install.

Storage remains legacy source-copy in Backkit and in-process only; no HTTP server exists in either form. Its OpenAPI document is a future proposal, not a running service.

## Does importing an email package start a server?

No. Importing `@plughub_/email`, `@plughub_/provider-email-resend`, or `@plughub_/provider-email-smtp` never starts a server, and the providers no longer ship `src/main.ts`, `createServer`, Hono, `@hono/node-server`, or `dev`/`start` scripts. `@plughub_/email-hono` exports only `createEmailApp(service)`; it also does not listen. Start your own server only if you choose to mount that app.

## Where is the OpenAPI contract in my project?

It is not copied into Backkit-generated projects and it is not included in provider npm packages. Contract documents stay in the registry under `registry/<capability>/`.

The optional `@plughub_/email-hono` adapter implements the email contract's HTTP routes (`POST /emails`, `GET /emails/:id`, `GET /health`), and Backkit's `--http` scaffold mounts it in an app-owned server. Neither the adapter nor packages serve the OpenAPI document as an endpoint. For storage, `registry/storage/openapi.yaml` is a future, non-normative proposal for a possible HTTP surface; no storage HTTP server exists, and the package's type declarations are the interface.

If you need the contract file in your repository, copy it from the registry and commit it with your code. Treat it as the version you tested against.

## I edited Backkit-generated code and want to update

There is no upgrade command for generated glue. For Email, update package versions in `backend/email/package.json` with your package manager, or regenerate with `--force` (which backs up the old directory first) and merge your changes from the backup. Generated glue is intentionally thin, so keep custom logic in your own modules around the packages. `.env` is preserved for the same provider or saved as `.env.bak` on switch; review the backup and `.env` handling above.

For Storage's legacy source-copy scaffold, `--force` regenerates the copied directory and discards local edits outside `.env`; keep custom changes in a separate module or merge them manually.

## The package or generated code is experimental. Should I use it in production?

That is your call. Everything in the registry is marked `experimental`; contracts and package APIs can change in a minor release. Pin package versions in `package.json`, read changelogs before updating, and keep a single compatible `@plughub_/email` copy. For HTTP, remember **SEC-02 remains open**: neither `@plughub_/email-hono` nor the optional `--http` generator provides authentication, authorization, sender/tenant policy, rate limiting, or TLS, and the HTTP adapter adds no body-size limit or loopback default. Do not expose HTTP publicly without separate application or reverse-proxy controls.

If you find a contract problem, open an issue. Contract changes are easier to make while the registry is small.
