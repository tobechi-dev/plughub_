# CLI reference

`backkit` is the scaffold (code generation) path for Plughub. It copies provider source from the bundled registry into your project. For the library (npm package) path, install `@plughub_/provider-<capability>-<provider>` and import it in-process; see [Quickstart](/docs/quickstart).

Both delivery modes read the same registry entries. This page covers only the CLI commands.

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

Interactive setup for a project. It asks which capabilities you want, asks for a provider when a capability has more than one, scaffolds each choice into `./backend/<capability>`, and writes a project-level `backkit.json` with the installed set.

It then offers to install each scaffolded provider's runtime dependencies in its own directory. Declining prints the install command for the detected package manager.

```bash
npx @plughub_/backkit init
```

`init` requires an interactive terminal (a TTY on stdin and stdout). In a script or other non-interactive shell it exits `1` with a `NON_INTERACTIVE` error before creating any files. It has no flags; use `add` for scripted setup.

## `backkit add <capability>`

Scaffolds one capability into `./backend/<capability>`.

```bash
npx @plughub_/backkit add email --provider resend
```

| Flag              | Default    | What it does                                                                                                        |
| ----------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `--provider <id>` | none       | Selects the provider. Required when a capability has more than one.                                                 |
| `--force`         | off        | Deletes and regenerates an existing target directory. Handles `.env` as described below.                            |
| `--no-install`    | install on | Skips the dependency install prompt and leaves files on disk without installing.                                    |
| `--json`          | off        | Prints the scaffold result as JSON and exits. Skips dependency installation, prompts, warnings, and setup guidance. |

When the target already exists, `add` stops with a `TARGET_EXISTS` error. Remove `backend/<capability>` or pass `--force`.

### Non-interactive shells

If the provider has dependencies, `add` needs to ask before installing them. In a non-TTY shell, an invocation without `--no-install` or `--json` exits `1` with a `NON_INTERACTIVE` error before writing any files. Pass one of those flags:

```bash
npx @plughub_/backkit add email --provider resend --no-install
npx @plughub_/backkit add email --provider resend --json
```

The install prompt happens before scaffolding. Cancelling it leaves the project unchanged; answering no skips installation and continues with the scaffold.

### `--force` and `.env`

`--force` removes the existing `backend/<capability>` directory and scaffolds it fresh, so files from a previous provider or older scaffold do not remain.

- Same provider: an existing `.env` is preserved as-is.
- Different provider: the old `.env` is saved to `.env.bak` in the generated directory, and `.env` is recreated from the new provider's `.env.example`. The backup is created with mode `600`.
- Files such as local edits outside `.env` are deleted. Commit or copy anything you want to keep before using `--force`.

### `--json`

`--json` prints an object with the target directory, the files copied, and the runtime dependencies:

```json
{
  "targetDir": "/path/to/project/backend/email",
  "filesCopied": [
    "backend/email/.env.example",
    "backend/email/CHANGELOG.md",
    "backend/email/LICENSE",
    "backend/email/README.md",
    "backend/email/package.json",
    "backend/email/provider.yaml",
    "backend/email/src/adapter.ts",
    "backend/email/src/config-utils.ts",
    "backend/email/src/config.ts",
    "backend/email/src/errors.ts",
    "backend/email/src/index.ts",
    "backend/email/src/lib.ts",
    "backend/email/src/main.ts",
    "backend/email/src/reliability.ts",
    "backend/email/src/schemas.ts",
    "backend/email/src/server.ts",
    "backend/email/src/store.ts",
    "backend/email/src/transport.ts",
    "backend/email/src/transports/resend.ts",
    "backend/email/tsconfig.json",
    "backend/email/.env",
    "backend/email/package.json",
    "backend/email/tests/smoke.test.ts",
    "backend/email/backkit.json"
  ],
  "dependencies": ["@hono/node-server@^2.1.12", "hono@^5.0.3", "zod@^4.6.7"]
}
```

`targetDir` is absolute. `filesCopied` paths are relative to the directory where you ran the command, and the list covers the scaffolded files, `.env.bak` when a provider switch backs up an old env, and root `backkit.json` when it was updated. The generated `package.json` appears when it is copied and again when it is rewritten. Dependency ranges track the registry copy bundled with the CLI, so they can move between CLI releases. `--json` does not install dependencies and does not print setup guidance.

That makes `add` usable from an agent or a setup script:

```bash
npx @plughub_/backkit add storage --provider s3 --json
```

### Project metadata

`init` writes a project-level `backkit.json` with `version` (the metadata schema version), `installed`, and `createdAt`. When that file already exists, `add` updates its `installed` map for the capability and preserves the other fields, including `version` and `createdAt`. It lists root `backkit.json` in `filesCopied` when updated. If no root `backkit.json` exists, `add` writes only the per-provider `backkit.json`. A malformed root metadata file fails with `INVALID_PROJECT_METADATA` before scaffolding.

Each generated provider directory has its own `backkit.json` recording `capability`, `capabilityVersion`, `provider`, `providerVersion`, and `installedAt`. The generated package's `package.json` version matches `providerVersion`.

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

`hint` and `details` are optional. Error codes are `REGISTRY_NOT_FOUND`, `INVALID_REGISTRY`, `UNKNOWN_CAPABILITY`, `UNKNOWN_PROVIDER`, `MULTIPLE_PROVIDERS`, `NO_PROVIDERS`, `TARGET_EXISTS`, `SCAFFOLD_FAILED`, `NON_INTERACTIVE`, `INVALID_ARGUMENT`, `INVALID_PROJECT_METADATA`, and `INTERNAL_ERROR`.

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

If you are working on the registry itself, point `BACKKIT_REGISTRY` at your checkout so the CLI uses your local capabilities:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry backkit list
```

Unset `BACKKIT_REGISTRY` to use steps 2 and 3.

## Package manager detection

For the install prompt and printed setup commands, `backkit` looks for a lockfile in the current directory and then each parent directory up to the filesystem root. It recognizes `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lockb`, and `bun.lock`. If none is found, it falls back to `npm`.

The detected package manager is used for the install prompt and every printed command, such as `npm install` / `npm run dev` for npm projects or `pnpm install` / `pnpm dev` for pnpm projects. Library-only providers such as S3 do not print a `dev` command.

## Exit behavior

`backkit` exits with status `1` when it cannot find a registry, the `BACKKIT_REGISTRY` override is invalid, it does not recognize a capability or provider, a required argument is missing, the target exists without `--force`, or scaffolding fails. In JSON mode the error is on stderr in the shape shown above.

Cancelling a prompt exits with status `0`. In `add`, the install confirmation happens before scaffolding, so cancelling it leaves the project unchanged.

Dependency install failures are reported but do not fail the scaffold. The generated code is already on disk; install the dependencies yourself in `backend/<capability>`.

## Generated files

Every scaffold writes:

- the provider source, `provider.yaml`, `LICENSE`, self-contained `tsconfig.json`, per-provider `README.md`, `.env.example`, and `CHANGELOG.md`
- a rewritten private local `package.json` (`private: true`, name `plughub-backend-<capability>-<provider>`, version matching the provider manifest, no publish metadata) and a runnable `tests/smoke.test.ts`
- `.env`, copied from `.env.example` on a fresh scaffold or when `--force` switches providers; a same-provider `--force` preserves an existing `.env` (see above)
- `backkit.json`, recording the capability, provider, versions, and install time

Both email providers and the S3 storage provider ship `.env.example`, a README, and a changelog, so those appear in `backend/<capability>/`. Email scaffolds include `dev` and `start` scripts and (for SMTP) a `docker-compose.yml` for Mailpit. S3 is library-only: its generated package has `build`, `typecheck`, and `test` scripts but no `dev`/`start`, and the CLI prints in-process usage instead of a start command.

The capability's contract documents stay in the registry. They are not copied into scaffolds or bundled in provider npm packages. The scaffolded email HTTP entry point (`src/main.ts`) implements those routes (`POST /emails`, `GET /emails/:id`, `GET /health`), while `src/index.ts` is a side-effect-free barrel that exports `createEmailService`, `loadConfig`, `createServer` (a Hono app factory that does not listen by itself), and the other library APIs. The npm email packages expose only that barrel through their `exports` map; importing them never starts an HTTP server. Neither form serves the OpenAPI document over HTTP; an app depends on the implemented request and response shapes, not on a served spec. Storage's implemented API is imported in-process, so its types come from the generated source or the npm package's type declarations; its OpenAPI document is a future, non-normative proposal.

For library usage, the same provider exports come from `@plughub_/provider-<capability>-<provider>` and nothing is written to `backend/`. See [Registry](/docs/registry) for how both channels are built from the same provider directory.
