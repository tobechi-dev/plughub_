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

Do not put API keys, tokens, or customer data in an issue. Redact them before you paste logs.

## Before you open an issue

1. Search the existing issues and discussions.
2. Check [Troubleshooting](/docs/troubleshooting).
3. Note which delivery mode you are using: scaffolded source from `backkit add`, or an npm package imported in-process.
4. Try the smallest reproduction you can.

A useful bug report includes:

- the command you ran for the scaffold path, or the package name and version from `package.json` for the library path, with secrets removed;
- what you expected and what happened instead;
- your operating system, Node version, and package manager;
- the provider and capability ids from `backkit list` when the scaffold is involved;
- the generated `backkit.json` if the scaffold itself is involved.

## How fixes are documented

When an issue is resolved, the fix belongs in three places:

- a pull request with a test or a clear reproduction;
- a changeset when the CLI or a provider changes;
- a docs update, usually in [Troubleshooting](/docs/troubleshooting), when the problem can affect someone else.

If you find a workaround before a fix lands, open a discussion or comment on the issue. Workarounds get written into the troubleshooting page so the next person does not have to rediscover them.

## Ways to contribute

### Improve the docs

Documentation lives in the `docs/` directory and is published as this site. Corrections, clearer examples, and new troubleshooting entries are useful contributions. Small docs fixes do not need a changeset.

### Add a provider

Providers are the most direct way to make the registry useful. Pick a capability, copy an existing provider, implement the contract, and add contract tests. Keep the library entry point side-effect-free so the same provider works as scaffolded source and as an npm package. Read [Registry](/docs/registry) for the structure and [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md) for the workflow.

### Add a capability

A capability needs a contract before it needs code. Open a proposal first so the interface can be discussed while it is still cheap to change.

### Work on the CLI or site

The CLI and the manifest schemas are in `apps/cli` and `packages/core`. The landing page and docs reader are in `apps/web`. Bugs with a reproduction are the easiest place to start.

## Contribution flow

1. Open or claim an issue so work is visible.
2. Fork the repository and branch from `main`.
3. Follow the commit format in [CONTRIBUTING.md](https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md).
4. Add a changeset for code changes.
5. Run the tests, typecheck, and lint before opening a pull request.
6. Open the pull request against `main` and keep it focused.

Maintainer reviews are best effort. A focused pull request with tests gets reviewed faster than a large one without.
