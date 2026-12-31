# Community

Plughub is a small open-source project. The fastest way to get help is to ask in the right place with enough detail for someone to reproduce the problem.

## Where to go

| You want to                      | Go to                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| Ask how something works          | [GitHub Discussions](https://github.com/tobechi-dev/plughub_/discussions)                  |
| Report a reproducible bug        | [Bug report](https://github.com/tobechi-dev/plughub_/issues/new/choose)                    |
| Suggest a feature                | [Feature request](https://github.com/tobechi-dev/plughub_/issues/new/choose)               |
| Propose a capability or provider | [New capability or provider](https://github.com/tobechi-dev/plughub_/issues/new/choose)    |
| Report a security problem        | [SECURITY.md](https://github.com/tobechi-dev/plughub_/blob/main/SECURITY.md)               |
| Read the contribution rules      | [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md)       |
| Read the code of conduct         | [CODE_OF_CONDUCT.md](https://github.com/tobechi-dev/plughub_/blob/main/CODE_OF_CONDUCT.md) |

Discussions is the place for questions, ideas, and showing what you built. Issues are for work that can be closed: a bug with a reproduction, a scoped feature, or a capability proposal with enough detail to evaluate.

Do not put API keys, tokens, `.env` contents, or customer data in an issue. Redact them before you paste logs.

## Before you open an issue

1. Search the existing issues and discussions.
2. Check [Troubleshooting](/docs/troubleshooting).
3. Note how you are consuming the capability:
   - packages installed directly (for example `@plughub_/email` plus a provider package);
   - optional Backkit-generated glue (`backend/<capability>`, `in-process` or `--http`);
   - a legacy copied-source project generated before the package migration (see the [migration guide](/docs/email-packages-migration)).
4. Try the smallest reproduction you can.

A useful bug report includes:

- the command you ran for Backkit-generated glue, or the package names and versions from `package.json`/your lockfile, with secrets removed;
- whether Email is used in-process or through optional `@plughub_/email-hono`/`--http`, and whether Storage's legacy source-copy path is involved;
- what you expected and what happened instead;
- your operating system, Node version, and package manager;
- the provider and capability ids from `backkit list` when Backkit is involved;
- the generated `backkit.json` if generation itself is involved.

## How fixes are documented

When an issue is resolved, the fix belongs in three places:

- a pull request with a test or a clear reproduction;
- a changeset when a package, manifest metadata, or the CLI changes (independent package versions, no fixed/locked groups);
- a docs update, usually in [Troubleshooting](/docs/troubleshooting) or the [migration guide](/docs/email-packages-migration), when the problem can affect someone else.

If you find a workaround before a fix lands, open a discussion or comment on the issue. Workarounds get written into the troubleshooting page so the next person does not have to rediscover them.

## Ways to contribute

### Improve the docs

Documentation lives in the `docs/` directory and is published as this site. Corrections, clearer examples, and new troubleshooting entries are useful contributions. Keep the package-first framing: packages are the primary runtime, Backkit is optional glue, Storage S3 remains on its legacy source-copy path, and HTTP security warnings must stay accurate (SEC-02 remains open). Small docs fixes do not need a changeset.

### Add a provider

Providers are the most direct way to make the registry useful. For Email, copy an existing package-based provider, depend on `@plughub_/email`, implement the configuration and transport, and keep explicit compatibility re-exports without copying canonical runtime files or exporting `createServer`. Add tests for config, retries/timeouts, error mapping, and canonical error identity. Do not add HTTP bootstraps or Hono dependencies to providers; optional Hono routes belong in `@plughub_/email-hono`. Read [Registry](/docs/registry) for the structure and [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md) for the workflow.

### Add a capability

A capability needs a contract before it needs code. Open a proposal first so the interface can be discussed while it is still cheap to change. If multiple providers will share runtime behavior, plan a canonical package rather than copying shared files into each provider.

### Work on the CLI, canonical packages, or site

The CLI, canonical Email packages, and manifest schemas are in `apps/cli`, `packages/email`, `packages/email-hono`, and `packages/core`. The landing page and docs reader are in `apps/web`. Bugs with a reproduction are the easiest place to start. Avoid adding new website routes; public docs pages are registered in `apps/web/src/lib/docs.ts` using existing navigation.

## Contribution flow

1. Open or claim an issue so work is visible.
2. Fork the repository and branch from `main`.
3. Follow the commit format in [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md).
4. Add a changeset for code changes. Keep release batches/dependency ordering in mind (core/canonical, then adapters/providers, then Backkit, then docs/website).
5. Run the tests, typecheck, lint, package checks, scaffold checks, and metadata checks before opening a pull request.
6. Open the pull request against `main` and keep it focused.

Maintainer reviews are best effort. A focused pull request with tests gets reviewed faster than a large one without.
