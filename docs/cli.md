# CLI reference

`backkit` is the optional installer and glue generator for Plughub. Packages are the primary delivery path: install the capability runtime and provider package directly when you do not need generated project files. For Email, Backkit generates thin project-owned glue that depends on the canonical runtime and provider package; it does **not** copy email runtime or provider source. Storage S3 keeps its existing legacy source-copy scaffold path.

The command is `backkit`, published as [`@plughub_/backkit`](https://www.npmjs.com/package/@plughub_/backkit).

```bash
npx @plughub_/backkit <command>
```

Installing globally also works:

```bash
npm install -g @plughub_/backkit
backkit <command>
```

`backkit --version` prints the version from the installed CLI package's `package.json`.

## `backkit init`

Interactive setup for a project. It asks which capabilities you want, asks for a provider when a capability has more than one, generates each choice into `./backend/<capability>`, and writes a project-level `backkit.json` with the installed set.

For Email, `init` selects and generates the default in-process glue (equivalent to `add email --provider <id>` without `--http`). It prints an info message explaining that in-process is the default and that `add email --provider <id> --http` is the explicit opt-in for an app-owned HTTP bootstrap. Storage uses its legacy source-copy path.

It then offers to install each generated project's runtime dependencies in its own directory. Declining prints the install command for the detected package manager.

```bash
npx @plughub_/backkit init
```

`init` requires an interactive terminal (a TTY on stdin and stdout). In a script or other non-interactive shell it exits `1` with a `NON_INTERACTIVE` error before creating any files. It has no flags; use `add` for scripted setup.

## `backkit add <capability>`

Generates one capability into `./backend/<capability>`.

```bash
npx @plughub_/backkit add email --provider resend
```

| Flag              | Default           | What it does                                                                                                                                                                     |
| ----------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--provider <id>` | none              | Selects the provider. Required when a capability has more than one.                                                                                                              |
| `--http`          | off               | Email only: explicitly opts into an app-owned HTTP bootstrap using `@plughub_/email-hono` with loopback-first defaults, guardrails, and security warnings. Rejected for Storage. |
| `--force`         | off               | Backs up and regenerates an existing target directory. Handles `.env` as described below.                                                                                        |
| `--no-install`    | install prompt on | Skips the dependency install prompt and leaves files on disk without installing.                                                                                                 |
| `--json`          | off               | Prints the result as JSON and exits. Skips dependency installation, prompts, warnings, and setup guidance.                                                                       |

When the target already exists, `add` stops with a `TARGET_EXISTS` error. Remove `backend/<capability>` or pass `--force`.

### Email generation modes

**Default: in-process package glue.** `backkit add email --provider resend` generates:

- `package.json` — private project manifest depending only on `@plughub_/email` and the selected provider package, with explicit compatible ranges from the registry package metadata; no `prepack` or publish metadata
- `src/email.ts` — thin glue re-exporting provider package APIs and exporting `createEmailServiceFromEnv(env?)`; no copied runtime
- `.env.example` and `.env` (mode `0600`) — placeholders generated from provider config metadata
- `backkit.json` — generator version, capability/provider versions, package names and ranges, mode, generated/owned files, and timestamp
- `tsconfig.json`, `README.md`, `tests/smoke.test.ts`

The default project has no HTTP server, no Hono or `@hono/node-server` dependency, no `createServer`, and no `dev`/`start` scripts.

**Explicit `--http` opt-in.** `backkit add email --provider smtp --http` adds `src/app.ts` (Hono app with `createEmailApp(service)` plus baseline middleware) and `src/main.ts` (app-owned Node server), declares `@plughub_/email-hono`, `hono`, and `@hono/node-server`, and adds `dev`/`start` scripts that load `.env`. Defaults protect against accidental public exposure:

| Setting                   | Default           | Behavior                                                                                              |
| ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------- |
| `HOST`                    | `127.0.0.1`       | Loopback by default; non-loopback override prints a prominent warning and is not supported by default |
| `PORT`                    | `8787`            | Listen port                                                                                           |
| `MAX_BODY_BYTES`          | `1048576` (1 MiB) | Body cap enforced before JSON parsing/logging; overflow returns `413`                                 |
| `REQUEST_TIMEOUT_MS`      | `30000` (30s)     | Request timeout returns `504`                                                                         |
| `MAX_CONCURRENT_REQUESTS` | `10`              | Excess concurrent in-flight requests return `503`                                                     |
| `SHUTDOWN_TIMEOUT_MS`     | `10000` (10s)     | Bounded graceful SIGINT/SIGTERM drain                                                                 |

CLI guidance, README, `.env.example`, and startup logs state that these are baseline DoS guardrails, **not** full security hardening: no authentication, authorization, sender/tenant policy, rate limiting, or TLS. SEC-02 remains open and unresolved. Storage rejects `--http` with `INVALID_ARGUMENT`; Storage is in-process only.

**Missing metadata fails clearly.** Email generation requires validated `packages` metadata in the capability and provider manifests (`capability.yaml` / `provider.yaml`). If it is missing, invalid, uses a `workspace:` range, or the HTTP integration lacks required host dependencies, generation fails with `INVALID_REGISTRY_METADATA`. Backkit does not copy provider source as a fallback.

### Non-interactive shells

If the generated project has dependencies, `add` needs to ask before installing them. In a non-TTY shell, an invocation without `--no-install` or `--json` exits `1` with a `NON_INTERACTIVE` error before writing any files. Pass one of those flags:

```bash
npx @plughub_/backkit add email --provider resend --no-install
npx @plughub_/backkit add email --provider resend --json
```

The install prompt happens before generation. Cancelling it leaves the project unchanged; answering no skips installation and continues.

### `--force`, backups, and `.env`

For Email, `--force` is backup-first: before modifying or removing anything in `backend/email`, Backkit copies the existing directory to a sibling timestamped backup such as `backend/email.backup-<timestamp>` (with a suffix if needed) and restricts the backup mode to `0700`. If the backup fails, generation fails with `BACKUP_FAILED` and no files are changed.

For the new Email project:

- Same provider: an existing `.env` is preserved as-is with its existing mode (expected `0600`); generated files are rebuilt from packages.
- Different provider: the old `.env` is saved to `.env.bak` in the generated directory with mode `0600`, and a fresh `.env` is generated from the new provider metadata with mode `0600`.
- Other user files in the old target remain in the sibling backup for review/restoration, not in the regenerated directory.
- For Storage's legacy source-copy path, `--force` continues to regenerate the copied source directory; `.env` is preserved for the same provider or backed up to `.env.bak` (mode `0600`) on provider switch. Existing local edits in `backend/storage` are discarded, so commit or back them up first.

### `--json`

`--json` prints an object with the target directory, generated files, runtime dependencies, mode, and package metadata. Example for the default in-process Email glue:

```json
{
  "targetDir": "/path/to/project/backend/email",
  "filesCopied": [
    "backend/email/.env",
    "backend/email/.env.example",
    "backend/email/README.md",
    "backend/email/backkit.json",
    "backend/email/package.json",
    "backend/email/src/email.ts",
    "backend/email/tests/smoke.test.ts",
    "backend/email/tsconfig.json"
  ],
  "dependencies": ["@plughub_/email@^0.1.0", "@plughub_/provider-email-resend@^0.2.0"],
  "mode": "in-process",
  "packages": {
    "canonical": { "name": "@plughub_/email", "range": "^0.1.0" },
    "provider": { "name": "@plughub_/provider-email-resend", "range": "^0.2.0" },
    "hostDependencies": []
  }
}
```

Ranges shown are registry target metadata; check npm for currently published versions. `targetDir` is absolute. `filesCopied` paths are relative to the directory where you ran the command, and include `.env.bak` when a provider switch backs up an old env and root `backkit.json` when updated. For `--http`, `mode` is `http`, `filesCopied` also includes `backend/email/src/app.ts` and `backend/email/src/main.ts`, `dependencies` includes `@plughub_/email-hono`, `hono`, and `@hono/node-server`, and `packages` includes `integration` and `hostDependencies`. `--json` does not install dependencies and does not print setup guidance or warnings.

That makes `add` usable from an agent or a setup script:

```bash
npx @plughub_/backkit add email --provider resend --json
```

### Project metadata

`init` writes a project-level `backkit.json` with `version` (the metadata schema version), `installed`, and `createdAt`. When that file already exists, `add` updates its `installed` map for the capability and preserves the other fields, including `version` and `createdAt`. It lists root `backkit.json` in `filesCopied` when updated. If no root `backkit.json` exists, `add` writes only the generated project's `backkit.json`. A malformed root metadata file fails with `INVALID_PROJECT_METADATA` before generating. If updating root metadata fails after generation, `add` rolls back the target—restoring previous contents from the backup on `--force` or removing a newly generated target—and fails with `METADATA_WRITE_FAILED` (or `INVALID_PROJECT_METADATA` if the root file changed concurrently). Backups remain available for manual recovery.

Each generated project has its own `backkit.json`. For package-based Email glue it records:

- `generator` and `generatorVersion` (Backkit CLI package version)
- `capability`, `capabilityVersion`, `provider`, `providerVersion`
- `mode` (`in-process` or `http`)
- `packages` (canonical, provider, and for HTTP the integration and host dependencies, each with name and range)
- `dependencies` (name-to-range map)
- `generatedFiles` (owned file list) and `installedAt`/timestamp

The generated package's `package.json` version stays `0.0.0` and private; it is a project manifest, not a publishable package. Storage's legacy source-copy `backkit.json` keeps its existing capability/provider version metadata fields.

### Errors and JSON output

With `--json`, successful output goes to stdout. On any error, including argument errors, `add` and `list` write a single-line JSON object to stderr, leave stdout empty, and exit `1` (pretty-printed here for readability):

```json
{
  "error": {
    "code": "UNKNOWN_PROVIDER",
    "message": "unknown provider \"nope\" for capability \"email\".",
    "hint": "available: resend, smtp",
    "details": { "available": ["resend", "smtp"] }
  }
}
```

`hint` and `details` are optional. Error codes are `REGISTRY_NOT_FOUND`, `INVALID_REGISTRY`, `UNKNOWN_CAPABILITY`, `UNKNOWN_PROVIDER`, `MULTIPLE_PROVIDERS`, `NO_PROVIDERS`, `TARGET_EXISTS`, `SCAFFOLD_FAILED`, `NON_INTERACTIVE`, `INVALID_ARGUMENT`, `INVALID_PROJECT_METADATA`, `INVALID_REGISTRY_METADATA`, `BACKUP_FAILED`, `METADATA_WRITE_FAILED`, and `INTERNAL_ERROR`.

Without `--json`, errors are printed as `error: <message>` on stderr with an optional hint.

## `backkit list`

Prints the capabilities in the registry, their versions, statuses, and provider ids.

```bash
npx @plughub_/backkit list
```

```text
ID       NAME     VERSION  STATUS        PROVIDERS
───────  ───────  ───────  ────────────  ────────────
email    Email    0.1.0    experimental  resend, smtp
storage  Storage  0.1.0    experimental  s3
```

`--json` prints the same data as an array of capability summaries, each with a `manifest` and a `providers` array. Manifest parse warnings are suppressed in JSON mode so stdout and stderr stay parseable.

## How the registry is found

`backkit` looks for a registry in three places, in order:

1. The directory named by the `BACKKIT_REGISTRY` environment variable. If it is set but is not a valid registry, the command fails with an `INVALID_REGISTRY` error instead of falling back.
2. A `registry/` directory found by walking up from the current directory. This is how the monorepo works.
3. The registry bundled inside the installed CLI. This is how the published package works.

A directory counts as a registry when at least one immediate child contains a `capability.yaml`.

The CLI bundles registry manifests, contract documents, READMEs, configuration examples, and legacy Storage source. It excludes the Email package runtime source (`registry/email/shared/` no longer exists; `registry/email/providers/*/src/**` is excluded) because Email generation installs packages instead of copying source.

If you are working on the registry itself, point `BACKKIT_REGISTRY` at your checkout so the CLI uses your local capabilities:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry backkit list
```

Unset `BACKKIT_REGISTRY` to use steps 2 and 3.

## Package manager detection

For the install prompt and printed setup commands, `backkit` looks for a lockfile in the current directory and then each parent directory up to the filesystem root. It recognizes `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lockb`, and `bun.lock`. If none is found, it falls back to `npm`.

The detected package manager is used for the install prompt and every printed command. In-process Email glue and Storage print in-process import usage instead of a `dev` command; only Email `--http` projects print `dev`/`start` commands.

## Exit behavior

`backkit` exits with status `1` when it cannot find a registry, the `BACKKIT_REGISTRY` override is invalid, it does not recognize a capability or provider, a required argument is missing, the target exists without `--force`, registry package metadata is missing/invalid for Email generation, a backup fails, or generation fails. In JSON mode the error is on stderr in the shape shown above.

Cancelling a prompt exits with status `0`. In `add`, the install confirmation happens before generation, so cancelling it leaves the project unchanged.

Dependency install failures are reported but do not fail generation. The generated files are already on disk; install the dependencies yourself in `backend/<capability>`.

## Generated files

**Email (default in-process):** `package.json` (private; depends on `@plughub_/email` + selected provider; no `prepack`), `src/email.ts`, `tsconfig.json`, `README.md`, `tests/smoke.test.ts`, `.env.example`, `.env` (mode `0600`), and `backkit.json`. No runtime source, provider `CHANGELOG.md`/`LICENSE`/`provider.yaml`, Hono dependency, `createServer`, or HTTP script is generated.

**Email (`--http` opt-in):** adds `src/app.ts` and `src/main.ts` with the guardrails and SEC-02 warnings described above.

**Storage S3 (legacy source-copy):** copied provider source, `provider.yaml`, `LICENSE`, `tsconfig.json`, per-provider `README.md`, `.env.example`, `CHANGELOG.md`, rewritten private `package.json` (`private: true`, name `plughub-backend-storage-s3`, matching version metadata, no publish metadata, `build`/`typecheck`/`test` scripts and no `dev`/`start`), `tests/smoke.test.ts`, `.env` (mode `0600`), and `backkit.json`.

Contract documents stay in the registry and are not copied into generated projects or bundled in provider npm packages. `@plughub_/email-hono` implements `POST /emails`, `GET /emails/:id`, and `GET /health` for apps that mount it; generated HTTP scaffolds add an app-owned `serve` bootstrap, guardrails, and warnings. Neither packages nor scaffolds serve the OpenAPI document over HTTP. Storage's OpenAPI document remains a future, non-normative proposal; its implemented API is in-process.
