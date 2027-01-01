---
"@plughub_/backkit": minor
---

Generate Email backends as thin package-based glue instead of copying provider
source. `backkit add email` and `backkit init` now default to an in-process
service (`@plughub_/email` plus the selected provider); `backkit add email --http`
explicitly opts into a generated app-owned HTTP bootstrap using
`@plughub_/email-hono` with loopback-first binding, request body cap, timeout,
bounded concurrency, graceful shutdown, and warnings.

Breaking/migration:

- Generated Email projects no longer contain copied runtime files or a default
  HTTP server. Existing source-copy projects are legacy snapshots; see
  `docs/email-packages-migration.md`.
- Output is metadata-driven from validated registry package metadata; missing or
  invalid metadata fails clearly with no copy fallback.
- `--force` now creates a timestamped sibling backup before replacing a target
  and preserves user files; `.env` is kept for the same provider or moved to a
  `0600` `.env.bak` when switching providers.
- The CLI registry bundle excludes Email provider source and shared folders.
  Storage S3 scaffolding retains its existing legacy source-copy path.

Security: generated HTTP glue is baseline DoS guardrails only, not
production-hardened, and SEC-02 remains open.
