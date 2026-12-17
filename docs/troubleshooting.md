# Troubleshooting

Known problems, why they happen, and what to do about them. If your problem is not here, search [Discussions](https://github.com/tobechi-dev/plughub_/discussions) and then open an [issue](https://github.com/tobechi-dev/plughub_/issues/new/choose).

## The CLI cannot find a registry

This affects scaffold commands only; npm provider packages do not read the registry at runtime.

```text
error: could not find a registry.
```

`backkit` looks for `BACKKIT_REGISTRY`, then walks up from the current directory looking for a `registry/` folder, then falls back to the registry bundled in the published package.

If you installed from npm, reinstall the package. If you are running from a checkout, run the command inside the repository or point the variable at the registry:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry npx @plughub_/backkit list
```

## The target directory already exists

```text
/path/to/project/backend/email already exists.
Remove it first, or re-run with --force to overwrite.
```

The scaffold will not write into an existing directory by default.

Remove the directory and scaffold again:

```bash
rm -rf backend/email
npx @plughub_/backkit add email --provider smtp
```

`--force` copies over the directory but does not delete files that are no longer part of the provider. When switching providers, remove the directory first so stale transport files do not stay behind.

## A capability has more than one provider

```text
error: capability "email" has multiple providers.
specify one with --provider <id>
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

The scaffolded email provider scripts (`pnpm dev`, `pnpm start`) already pass `--env-file=.env`. An npm package cannot load `.env` for your app; that is the application's job.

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

Published package versions can differ from the capability or provider manifest versions in the registry. The version in your lockfile is the code your app runs. Because provider packages are experimental, pin the version and read the changelog before updating.

## Dependencies were not installed

Dependencies install inside `backend/<capability>`, not at the project root. If the install failed, or you used `--no-install` or `--json`, run the install in the generated directory with your package manager:

```bash
cd backend/email
pnpm install
```

The generated `package.json` is a normal package manifest, so any package manager can install and run it. Use whichever one your project already uses.

## The CLI told me to run `pnpm dev`

The generated setup guidance prints `pnpm dev` as an example. Use the equivalent command for your package manager:

| Package manager | Command       |
| --------------- | ------------- |
| pnpm            | `pnpm dev`    |
| npm             | `npm run dev` |
| yarn            | `yarn dev`    |
| bun             | `bun run dev` |

Run it from `backend/<capability>`, where the provider's `package.json` lives.

## SMTP messages do not arrive

The SMTP scaffold's `.env.example` points at `localhost:1025`, and the generated directory includes a compose file that starts Mailpit. That compose file is not included in the npm package.

In scaffold mode, start Mailpit from the generated directory:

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

The S3 provider validates the endpoint, access key, and secret before it creates a client. Check that the bucket exists and that the credentials have permission for the operation you are calling.

The S3 provider ships no `.env.example`, so a scaffold does not create `backend/storage/.env`. Create it yourself, or export the same variables in the shell that starts your app:

```dotenv
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY_ID=minio
S3_SECRET_ACCESS_KEY=minio-secret
S3_REGION=us-east-1
```

`createStorageService(loadConfig())` reads those values from `process.env`. If you pass a config object directly, the same validation applies. In library mode, make sure these variables are loaded by your runtime or framework before calling `loadConfig()`.

## Where is the OpenAPI contract in my project?

It is not copied into scaffolds and it is not included in provider npm packages. Contract documents stay in the registry, under `registry/<capability>/`.

The email providers implement the contract's HTTP routes, so an app can depend on the request and response shapes without a local copy. The providers do not serve the OpenAPI document as an endpoint. For storage, the generated TypeScript types or the npm package's type declarations are the interface.

If you need the contract file in your repository, copy it from the registry and commit it with your code. Treat it as the version you tested against.

## `backkit --version` prints `0.0.0`

The version string is hardcoded in the current CLI build, so it does not reflect the published package version. Check npm instead:

```bash
npm view @plughub_/backkit version
```

The scaffold's `backkit.json` records the capability and provider versions, not the CLI version. This is a known bug, not a problem with your install.

## `init` asks whether you are inside the Plughub monorepo

That error message is too specific. It appears whenever `init` cannot find a registry, including a broken npm install or a project outside the repository. If you installed from npm, reinstall `@plughub_/backkit`. If you are working from a checkout, run the command inside the repository or set `BACKKIT_REGISTRY`:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry npx @plughub_/backkit list
```

## I edited the generated code and want to update

There is no upgrade command. Remove the generated directory and scaffold again to pick up a newer registry version, or pass `--force` to copy over it without deleting stale files.

Keep local changes in a separate module that wraps the generated service, or commit the generated directory and merge updates by hand. Removing and re-scaffolding is the supported path, and it will discard edits inside `backend/<capability>`.

Library installs update through your package manager instead. Pin the package version in `package.json` and read the changelog before upgrading. Do not edit files in `node_modules`; keep custom logic in your own module around the imported service.

## The generated code is experimental. Should I use it in production?

That is your call. The contracts are marked `experimental`, and the published provider packages share that status. That means they can change in a minor release. Pin your scaffold in version control or pin package versions in `package.json`, and read the provider changelog before you update.

If you find a contract problem, open an issue. Contract changes are easier to make while the registry is small.
