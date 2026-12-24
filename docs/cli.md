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

## `backkit init`

Interactive setup for a project. It asks which capabilities you want, asks for a provider when a capability has more than one, scaffolds each choice into `./backend/<capability>`, and writes a project-level `backkit.json` with the installed set.

It then offers to install each scaffolded provider's runtime dependencies in its own directory. Declining leaves the install command in the output.

```bash
npx @plughub_/backkit init
```

`init` has no flags. Use `add` for scripted setup.

## `backkit add <capability>`

Scaffolds one capability into `./backend/<capability>`.

```bash
npx @plughub_/backkit add email --provider resend
```

| Flag              | Default    | What it does                                                                            |
| ----------------- | ---------- | --------------------------------------------------------------------------------------- |
| `--provider <id>` | none       | Selects the provider. Required when a capability has more than one.                     |
| `--force`         | off        | Copies over an existing target directory. Existing files are not deleted first.         |
| `--no-install`    | install on | Skips the dependency install prompt.                                                    |
| `--json`          | off        | Prints the scaffold result and exits. Skips dependency installation and setup guidance. |

When the target already exists, `add` stops with an error. Remove `backend/<capability>` or pass `--force` after reviewing what is already there.

`--json` prints an object with the target directory, the files copied, and the runtime dependencies. Paths are relative to where you ran the command, and the list is exactly what was written:

```json
{
  "targetDir": "/path/to/project/backend/email",
  "filesCopied": [
    "backend/email/.env.example",
    "backend/email/CHANGELOG.md",
    "backend/email/README.md",
    "backend/email/package.json",
    "backend/email/provider.yaml",
    "backend/email/src/index.ts",
    "backend/email/src/server.ts",
    "backend/email/.env",
    "backkit.json"
  ],
  "dependencies": ["@hono/node-server@^2.1.11", "hono@^4.13.23", "zod@^4.6.7"]
}
```

The snippet is abridged; the real list includes every copied file. Dependency ranges track the registry copy bundled with the CLI, so they can move between CLI releases. `--json` does not install dependencies and does not print the setup guidance.

That makes `add` usable from an agent or a setup script:

```bash
npx @plughub_/backkit add storage --provider s3 --json
```

## `backkit list`

Prints the capabilities in the registry, their versions, statuses, and provider ids.

```bash
npx @plughub_/backkit list
```

```text
ID       NAME     VERSION  STATUS        PROVIDERS
──────── ──────── ──────── ───────────── ─────────
email    Email    0.1.0    experimental  resend, smtp
storage  Storage  0.1.0    experimental  s3
```

`--json` prints the same data as an array of capability summaries, each with a `manifest` and a `providers` array.

## How the registry is found

`backkit` looks for a registry in three places, in order:

1. The directory named by the `BACKKIT_REGISTRY` environment variable, if it is a valid registry.
2. A `registry/` directory found by walking up from the current directory. This is how the monorepo works.
3. The registry bundled inside the installed CLI. This is how the published package works.

A directory counts as a registry when at least one immediate child contains a `capability.yaml`.

If you are working on the registry itself, point `BACKKIT_REGISTRY` at your checkout so the CLI uses your local capabilities:

```bash
BACKKIT_REGISTRY=/path/to/plughub_/registry backkit list
```

## Exit behavior

`backkit` exits with status `1` when it cannot find a registry, does not recognize a capability or provider, or fails to scaffold. Cancelling a prompt exits with status `0` without changing the project.

Dependency install failures are reported but do not fail the scaffold. The generated code is already on disk; install the dependencies yourself in `backend/<capability>`.

## Generated files

Every scaffold writes:

- the provider source, `package.json`, self-contained `tsconfig.json`, per-provider `README.md`, `.env.example`, and `CHANGELOG.md`
- a private local `package.json` (`private: true`, local name, version matching the provider manifest, no publish metadata) and a runnable `tests/smoke.test.ts`
- `.env`, copied from `.env.example` when `.env` does not already exist
- `backkit.json`, recording the capability, provider, versions, and install time

Both email providers and the S3 storage provider ship `.env.example`, a README, and a changelog, so those appear in `backend/<capability>/`. Email scaffolds include `dev` and `start` scripts and (for SMTP) a `docker-compose.yml` for Mailpit. S3 is library-only: its generated package has `build`, `typecheck`, and `test` scripts but no `dev`/`start`, and the CLI prints in-process usage instead of a start command.

The capability's contract documents stay in the registry. They are not copied into scaffolds or bundled in provider npm packages. The email providers implement those HTTP routes (`POST /emails`, `GET /emails/:id`, `GET /health`) in a separate entry point, while `src/index.ts` is a side-effect-free barrel that exports `createEmailService`, `loadConfig`, and the other in-process APIs. They do not expose the OpenAPI document over HTTP. An app depends on the implemented request and response shapes, not on a served spec. Storage is imported in-process, so its types come from the generated source or the npm package's type declarations.

For library usage, the same provider exports come from `@plughub_/provider-<capability>-<provider>` and nothing is written to `backend/`. See [Registry](/docs/registry) for how both channels are built from the same provider directory.
