# Quickstart

This guide adds email to a Node project and sends a message through Resend or a local SMTP server. You can consume the provider two ways: scaffold its source with the `backkit` CLI, or install the provider package from npm and import it in-process. Both paths use the same provider code and contract. You need Node.js, a package manager, and a terminal.

## 1. Pick a delivery mode

- **Scaffold (code generation)** copies editable TypeScript source into `./backend/email/`. Choose it when you want the files in your repository, want to run email as an HTTP service, or plan to edit the implementation. A scaffold is a snapshot with no upgrade command.
- **Library (npm package)** installs the same provider as a normal npm dependency and imports its service factory in-process. Choose it when you want updates to follow `package.json` and your lockfile, and do not need generated files.

The sections below walk through both paths separately. Use only one.

## Path A: Scaffold (code generation)

### 1. Run the CLI

```bash
npx @plughub_/backkit init
```

`init` asks which capabilities you want, then which provider to use for each. Pick **Email** and **Resend**, or **SMTP** if you want a local inbox. It scaffolds into `./backend/<capability>`, writes a project-level `backkit.json`, and offers to install dependencies in each generated directory.

To skip the interactive wizard, scaffold one capability directly:

```bash
npx @plughub_/backkit add email --provider resend
```

In a terminal, `add` offers to install dependencies. In a non-interactive shell, pass `--no-install` to scaffold without installing, or `--json` for machine-readable output:

```bash
npx @plughub_/backkit add email --provider resend --no-install
```

### 2. Set the provider configuration

When a provider ships an `.env.example`, `init` and `add` copy it to `.env` inside the generated directory. Both email providers ship one. Fill in the values for the provider you chose.

Resend:

```dotenv
RESEND_API_KEY=re_your_api_key
PORT=8787
```

SMTP, with defaults that point at a local Mailpit instance:

```dotenv
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=dev
SMTP_PASSWORD=dev
SMTP_SECURE=false
PORT=8787
```

### 3. Start the service

```bash
cd backend/email
pnpm dev
```

Use the install and run commands printed by the CLI for your package manager. `backkit` detects it from the nearest lockfile walking up from your project, falling back to `npm`; the equivalents are `npm run dev`, `yarn dev`, and `bun run dev`. The provider starts an HTTP server on port `8787` by default.

```bash
curl http://localhost:8787/health
```

```json
{ "ok": true }
```

### 4. Send an email

```bash
curl -X POST http://localhost:8787/emails \
  -H 'content-type: application/json' \
  -d '{
    "from": { "address": "you@example.com" },
    "to": [{ "address": "dev@example.com" }],
    "subject": "Hello from Plughub",
    "text": "This went through the email contract."
  }'
```

The service returns `202` with an email id. Read the record with `GET /emails/:id`.

If you chose SMTP, start Mailpit and open http://localhost:8025 to read the message. The bundled compose file lives in the scaffolded `backend/email/` directory:

```bash
cd backend/email
docker compose up -d
```

To import the scaffolded provider in-process instead of running the HTTP server, import `createEmailService` and `loadConfig` from `./backend/email/src/index.js`:

```ts
import { createEmailService, loadConfig } from './backend/email/src/index.js'

const email = createEmailService(loadConfig())
```

`loadConfig()` reads `process.env`; it does not load `.env` automatically. Load the file with your runtime (for example `node --env-file=.env app.js`) or pass a config object directly.

### 5. Add storage

```bash
npx @plughub_/backkit add storage
```

Storage has one provider, S3, so the CLI selects it. The scaffold copies `.env.example` to `backend/storage/.env`; edit that file and set `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`. Point them at any S3-compatible service, including MinIO or Cloudflare R2. `S3_ENDPOINT` must be an `http://` or `https://` URL, `S3_REGION` defaults to `us-east-1` when omitted, and `S3_PRESIGN_EXPIRY_SECONDS` controls the default download-link lifetime (`1`–`604800`, default `3600`).

Storage is in-process only right now: the generated package has no `dev` or `start` script. Import the generated service and let it read the environment (`loadConfig()` does not read `.env` automatically; use `node --env-file=backend/storage/.env` or your runtime's env loader):

```ts
import { createStorageService, loadConfig } from './backend/storage/src/index.js'

const storage = createStorageService(loadConfig())

try {
  const uploaded = await storage.uploadFile(
    'uploads',
    'hello.txt',
    Buffer.from('hello'),
    'text/plain',
  )
  console.log(uploaded.bucket, uploaded.key, uploaded.etag)

  const url = await storage.getDownloadUrl('uploads', 'hello.txt', {
    expiresInSeconds: 600,
  })
  console.log(url)
} finally {
  storage.close()
}
```

### 6. Switch providers

Regenerate the directory with `--force` and the other provider:

```bash
npx @plughub_/backkit add email --provider smtp --force
```

`--force` deletes the old scaffold and its stale provider files, saves the old `.env` to `.env.bak`, creates a fresh `.env` for SMTP, and updates the project-level `backkit.json`. Set the new `.env` values and restart the service. An app that calls the HTTP contract does not change. If you import `createEmailService` from the generated source, the import path stays the same but the provider configuration shape changes.

You can also remove `backend/email` and scaffold again without `--force`.

## Path B: Library (npm package)

### 1. Install a provider package

```bash
npm install @plughub_/provider-email-resend
```

Use `@plughub_/provider-email-smtp` for SMTP. The package adds a normal dependency to `package.json` and creates no `backend/` directory.

### 2. Set environment variables

Both email provider packages export `loadConfig()`, which reads and validates `process.env`. It does not read a `.env` file automatically. Load the file with your runtime or framework, or pass a config object directly.

Resend:

```dotenv
RESEND_API_KEY=re_your_api_key
```

SMTP:

```dotenv
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=dev
SMTP_PASSWORD=dev
SMTP_SECURE=false
```

For example, run your app with Node's env-file flag:

```bash
node --env-file=.env app.js
```

Or pass the config object yourself:

```ts
import { createEmailService } from '@plughub_/provider-email-resend'

const email = createEmailService({ apiKey: process.env.RESEND_API_KEY! })
```

### 3. Send an email in-process

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())

const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'This went through the email provider.',
})

console.log(result.id)
console.log(await email.getEmailStatus(result.id))
```

For SMTP, install `@plughub_/provider-email-smtp` and set the `SMTP_*` variables above. `createEmailService(loadConfig())` works the same way. If you want to read messages in Mailpit, point `SMTP_*` at an SMTP server you run locally; the bundled compose file is included with the scaffolded provider, not the npm package.

### 4. Add storage from npm

```bash
npm install @plughub_/provider-storage-s3
```

Configure `S3_ENDPOINT` (with `http://` or `https://`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and optionally `S3_REGION` (`us-east-1` by default) and `S3_PRESIGN_EXPIRY_SECONDS` (`1`–`604800`, default `3600`), then import the service:

```ts
import { createStorageService, loadConfig } from '@plughub_/provider-storage-s3'

const storage = createStorageService(loadConfig())

try {
  const uploaded = await storage.uploadFile(
    'uploads',
    'hello.txt',
    Buffer.from('hello'),
    'text/plain',
  )
  console.log(uploaded.etag)

  const url = await storage.getDownloadUrl('uploads', 'hello.txt', {
    expiresInSeconds: 600,
  })
  console.log(url)
} finally {
  storage.close()
}
```

Storage has no HTTP server in either delivery mode.

### 5. Switch providers in library mode

Replace the provider package, then update the import specifier and environment values:

```bash
npm uninstall @plughub_/provider-email-resend
npm install @plughub_/provider-email-smtp
```

```ts
import { createEmailService, loadConfig } from '@plughub_/provider-email-smtp'

const email = createEmailService(loadConfig())
```

Calls to `sendEmail` and `getEmailStatus` do not change. Provider package versions are experimental, so pin them in `package.json` and update deliberately. If you prefer generated source, remove `backend/email` and scaffold the other provider as in Path A.

## Next

- [Core concepts](/docs/concepts) explains contracts, providers, adapters, and swapping in both modes.
- [CLI reference](/docs/cli) covers flags, JSON output, and registry discovery for the scaffold path.
- [Registry](/docs/registry) lists what ships and how both distribution channels work.
- [Troubleshooting](/docs/troubleshooting) lists known problems and fixes.
