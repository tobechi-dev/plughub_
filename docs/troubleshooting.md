# Troubleshooting

Known problems, why they happen, and what to do about them. If your problem is not here, search [Discussions](https://github.com/tobechi-dev/plughub_/discussions) and then open an [issue](https://github.com/tobechi-dev/plughub_/issues/new/choose).

## The CLI cannot find a registry

This affects scaffold commands only; npm provider packages do not read the registry at runtime.

```text
error: could not find a registry.
```

`backkit` looks for `BACKKIT_REGISTRY`, then walks up from the current directory looking for a `registry/` folder, then falls back to the registry bundled in the published package.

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

The scaffold will not write into an existing directory by default.

Remove the directory and scaffold again:

```bash
rm -rf backend/email
npx @plughub_/backkit add email --provider smtp
```

Or pass `--force` to delete the directory and regenerate it:

```bash
npx @plughub_/backkit add email --provider smtp --force
```

`--force` removes stale provider files before copying the new scaffold. If you regenerate with the same provider, an existing `.env` is preserved. If you switch providers, the old `.env` is saved to `.env.bak` and a fresh `.env` is created from the new provider's `.env.example`. Other local edits in the directory are discarded, so commit or back them up first.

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

## Library mode: environment variables are missing

`loadConfig()` reads `process.env` and does not load a `.env` file automatically. If it throws an `Invalid Resend configuration`, `Invalid SMTP configuration`, or `Invalid S3 configuration` error, the provider's variables were not present when the factory ran.

Provide them through your runtime or framework. For example, run your app with Node's env-file flag:

```bash
node --env-file=.env app.js
```

Or pass a config object directly to `createEmailService` or `createStorageService`:

```ts
const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
```

The scaffolded email provider scripts (`dev` and `start`) already pass `--env-file=.env`; run them from `backend/email` using the command printed by the CLI for your package manager. An npm package cannot load `.env` for your app; that is the application's job.

## Library mode: no backend directory is created

The npm packages do not scaffold files. Installing `@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`, or `@plughub_/provider-storage-s3` adds a dependency only. Import the factory and `loadConfig` from the package.

If you want editable source, a generated `.env`, or the email HTTP service entry point, use the scaffold path:

```bash
npx @plughub_/backkit add email --provider resend
```

## Which provider package version am I using?

Check `package.json` and your lockfile, or query npm:

```bash
npm view <package> version
```

Each provider package version is aligned with its `provider.yaml` and changelog; capability manifest versions track the capability contract independently and may differ. The version in your lockfile is the code your app runs. Because provider packages are experimental, pin the version and read the changelog before updating.

## Dependencies were not installed

Dependencies install inside `backend/<capability>`, not at the project root. If the install failed, or you used `--no-install` or `--json`, run the install in the generated directory with your package manager:

```bash
cd backend/email
npm install
```

Use `pnpm install`, `yarn install`, or `bun install` instead if that is your package manager. `backkit` detects the package manager from the nearest lockfile (`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lockb`, or `bun.lock`) walking up from the current directory, falling back to `npm`. The generated `package.json` is a private local package manifest (`private: true`, name `plughub-backend-<capability>-<provider>`, no publish metadata) that any package manager can install dependencies from. Its scripts depend on the capability: email scaffolds include `dev`, `start`, `build`, `typecheck`, and `test`; the S3 scaffold includes `build`, `typecheck`, and `test` but no `dev` or `start` script because storage is in-process only. The email `start` script runs the compiled `dist/main.js`, so run `build` before `start`.

## The CLI printed a different package manager than I use

The setup guidance uses the package manager `backkit` detected from the nearest lockfile walking up from the directory where you ran the command. If no lockfile was found in the current directory or any parent, it falls back to `npm`. Run the command from inside your project or add the lockfile at the project root if detection picked the wrong one.

The commands map to:

| Package manager | Run command   |
| --------------- | ------------- |
| pnpm            | `pnpm dev`    |
| npm             | `npm run dev` |
| yarn            | `yarn dev`    |
| bun             | `bun run dev` |

Run it from `backend/<capability>`, where the provider's `package.json` lives. Library-only providers such as S3 have no `dev` script and the CLI prints in-process usage instead.

## SMTP messages do not arrive

The SMTP scaffold's `.env.example` points at `localhost:1025`, and the generated directory includes a compose file that starts Mailpit. That compose file is not included in the npm package.

In scaffold mode, start Mailpit from the generated directory before starting the service or sending mail:

```bash
cd backend/email
docker compose up -d
```

Open http://localhost:8025 to read messages. If the port is already in use, change the mapping in `docker-compose.yml` and update `SMTP_PORT` in `.env`.

In library mode, run your own SMTP server and point `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_SECURE` at it. Check that those variables match the mail server you are actually running.

## Resend returns an authorization or sender error

The Resend provider reads `RESEND_API_KEY` from the environment (`loadConfig()` reads `process.env`; scaffold scripts pass `--env-file=.env`). A key that works in the dashboard can still fail if:

- the `from` address is not on a verified domain;
- the account is on the free tier, which restricts the sender and recipient addresses.

The example app uses `onboarding@resend.dev`, which is the address Resend allows on the free tier. Verify a domain in Resend before sending from your own.

If you use the npm package, confirm your app loaded `.env` before calling `loadConfig()`, or pass `{ apiKey }` directly to `createEmailService`.

## Storage fails with `Invalid S3 configuration`

`S3_ENDPOINT` must be a complete URL, including the scheme:

```dotenv
S3_ENDPOINT=http://localhost:9000
```

The S3 provider validates the endpoint (`http://` or `https://` only), access key, secret, region, and presign expiry before it creates a client. Validation errors name the corresponding `S3_*` variable. Check that the bucket exists and that the credentials have permission for the operation you are calling. If you create a service directly, validation still runs at construction.

The S3 scaffold ships `.env.example` and copies it to `backend/storage/.env`, so edit that file or export the same variables in the shell that starts your app:

```dotenv
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY_ID=minio
S3_SECRET_ACCESS_KEY=minio-secret
S3_REGION=us-east-1
S3_PRESIGN_EXPIRY_SECONDS=3600
```

`createStorageService(loadConfig())` reads those values from `process.env`. If you pass a config object directly, the same validation applies. In library mode, make sure these variables are loaded by your runtime or framework before calling `loadConfig()`.

## Does the npm email package start an HTTP server?

No. Importing `@plughub_/provider-email-resend` or `@plughub_/provider-email-smtp` never starts a server. Their package `exports` map exposes only the library barrel (`dist/index.js`), not the executable `dist/main.js`. That barrel exports `createEmailService`, `createServer(adapter)` (a Hono app factory that does not listen by itself), and supporting APIs. Import `createEmailService` and call `sendEmail`, or mount `createServer` in your own server.

The registry provider package manifests keep `dev` and `start` helper scripts for local development in this repository, and the published tarballs include the compiled `dist/main.js` because `files` lists `dist`. npm does not run package scripts on install. The supported ready-to-run HTTP entry point is the scaffolded `backend/email/src/main.ts` (built to `dist/main.js`), which serves `POST /emails`, `GET /emails/:id`, and `GET /health`.

Storage is in-process only in both delivery modes and has no HTTP server.

## Where is the OpenAPI contract in my project?

It is not copied into scaffolds and it is not included in provider npm packages. Contract documents stay in the registry, under `registry/<capability>/`.

The scaffolded email service (`backend/email/src/main.ts`) implements the email contract's HTTP routes (`POST /emails`, `GET /emails/:id`, and `GET /health`), so an app can depend on the request and response shapes without a local copy. Neither the scaffolded service nor the npm packages serve the OpenAPI document as an endpoint. For storage, `registry/storage/openapi.yaml` is a future, non-normative proposal for a possible HTTP surface; no storage HTTP server exists, and the generated TypeScript types or the npm package's type declarations are the interface.

If you need the contract file in your repository, copy it from the registry and commit it with your code. Treat it as the version you tested against.

## I edited the generated code and want to update

There is no upgrade command. Remove the generated directory and scaffold again to pick up a newer registry version, or pass `--force` to delete and regenerate it. `--force` preserves `.env` when the provider is unchanged; when switching providers it backs up the old `.env` to `.env.bak` and writes a fresh one. All other edits inside `backend/<capability>` are discarded.

Keep local changes in a separate module that wraps the generated service, or commit the generated directory and merge updates by hand. Removing and re-scaffolding, or using `--force`, is the supported update path.

Library installs update through your package manager instead. Pin the package version in `package.json` and read the changelog before upgrading. Do not edit files in `node_modules`; keep custom logic in your own module around the imported service.

## The generated code is experimental. Should I use it in production?

That is your call. The contracts are marked `experimental`, and the published provider packages share that status. That means they can change in a minor release. Pin your scaffold in version control or pin package versions in `package.json`, and read the provider changelog before you update.

If you find a contract problem, open an issue. Contract changes are easier to make while the registry is small.
