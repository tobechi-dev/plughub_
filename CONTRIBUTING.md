# Contributing to Plughub

Thanks for your interest in contributing to Plughub! We're building an open registry of pluggable backend capabilities for Node, delivered both as scaffolded TypeScript source and as npm provider packages. We're glad you're here.

## Getting Started

We use a **pnpm monorepo** powered by **Turborepo**.

### Prerequisites

- Node.js `v22.11` or higher
- pnpm `v9` or higher

### Setup

1. Fork and clone the repository.
2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Build all packages to ensure everything is wired up:

   ```bash
   pnpm build
   ```

4. Run the test suite:

   ```bash
   pnpm test
   ```

## Repository Structure

- `apps/cli` — the `backkit` CLI that scaffolds provider source into a project.
- `apps/web` — the landing page, documentation reader, and generated registry browser.
- `packages/core` — shared Zod schemas, manifest parsing, and validation.
- `registry/*` — capabilities, contracts, and provider implementations. Each provider directory is also published as `@plughub_/provider-<capability>-<provider>` on npm.
- `docs/` — documentation source rendered by the website and readable on GitHub.
- `examples/basic-api` — an integration test disguised as an example Express app.

## How to Contribute

### Adding a Provider to an Existing Capability

If you want to add a new provider (e.g., SendGrid for Email, or GCS for Storage):

1. Copy an existing provider directory (e.g., `cp -r registry/email/providers/resend registry/email/providers/sendgrid`).
2. Update `package.json` with the name `@plughub_/provider-<capability>-<provider>`.
3. Update `provider.yaml` with the new id, name, configuration requirements, and deployment notes.
4. Implement the transport and adapter in `src/`. Keep the adapter boundary: contract shapes in the adapter, vendor calls in the transport.
5. Keep `src/index.ts` a side-effect-free entry point that exports the library service factory (`createEmailService` or `createStorageService`) and `loadConfig`, so the package can be imported without starting a server. If the provider has an HTTP server, put its entry point in a separate file such as `src/main.ts`.
6. Add contract tests that run the shared suite against the new provider with external services mocked:

   ```bash
   pnpm --filter @plughub_/provider-email-sendgrid test
   ```

7. Add a README, a changelog entry, and an `.env.example` with placeholders only. Never commit real credentials.
8. Build and confirm the npm package includes compiled `dist/` JavaScript and type declarations.

The same provider directory is the source for both delivery modes: `backkit add` copies it into user projects, and the package is published to npm for in-process imports. Read [`docs/registry.md`](./docs/registry.md) for the manifest formats and quality bar.

### Adding a New Capability

If you want to add a completely new capability (e.g., Auth, Payments, Search):

1. Create a new folder in `registry/` (e.g., `registry/auth`).
2. Define `capability.yaml` and at least one contract document such as `openapi.yaml`.
3. Add the first provider under `providers/` following the provider checklist above.
4. Add validation tests to `packages/core/src/registry/validate.test.ts`.
5. Open an issue or discussion before writing a large implementation. Contracts are easier to agree on before the code exists.

## Development Workflow

We follow standard open-source practices to keep the project stable.

### 1. Branching

Create a branch off `main` with a descriptive name:

- `feat/add-sendgrid-provider`
- `fix/cli-add-command`
- `docs/update-readme`

### 2. Commit Messages

We use **Conventional Commits**. This allows our release pipeline to auto-generate changelogs.

Your commits must start with one of the following:

- `feat:` (A new feature)
- `fix:` (A bug fix)
- `docs:` (Documentation changes)
- `chore:` (Tooling, dependencies, or maintenance)

Example:

```text
feat(provider): add sendgrid email provider
```

### 3. Changesets

Because we use Changesets to manage versioning, any PR that changes code (features or fixes) must include a changeset.

Run:

```bash
pnpm changeset
```

Follow the prompts to select the affected packages and describe the change. Commit the generated `.md` file in your PR.

### 4. Pull Requests

- Make sure `pnpm test` passes locally.
- Make sure `pnpm typecheck` passes locally.
- Make sure `pnpm lint` passes locally.
- Open a PR against `main`.
- CI must pass before a maintainer can merge.
