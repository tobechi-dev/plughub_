---
"@plughub_/core": minor
---

Add additive optional package/compatibility metadata to capability and provider
manifests (`packages.canonical`, `packages.integrations`, and provider
`packages.provider`/`packages.canonical`) while keeping `schemaVersion: "1"` and
existing manifests valid. This is a tooling-only schema feature; Email runtime
packages do not depend on `@plughub_/core`.

Breaking/migration: none for existing manifests. The minimum release that reads
the new metadata is `@plughub_/core@0.2.0`.
