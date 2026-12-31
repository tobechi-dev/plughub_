# @plughub_/core

## 0.2.0

### Minor Changes

- [#129](https://github.com/tobechi-dev/plughub_/pull/129) [`e5322ff`](https://github.com/tobechi-dev/plughub_/commit/e5322ff76938ce967be8c8ef1adfb61c1a1de606) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add additive optional package/compatibility metadata to capability and provider
  manifests (`packages.canonical`, `packages.integrations`, and provider
  `packages.provider`/`packages.canonical`) while keeping `schemaVersion: "1"` and
  existing manifests valid. This is a tooling-only schema feature; Email runtime
  packages do not depend on `@plughub_/core`.
  
  Breaking/migration: none for existing manifests. The minimum release that reads
  the new metadata is `@plughub_/core@0.2.0`.

## 0.1.2

### Patch Changes

- [#126](https://github.com/tobechi-dev/plughub_/pull/126) [`7ba6827`](https://github.com/tobechi-dev/plughub_/commit/7ba6827c887bd195abd9fe33d3077a50f06d9a29) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Harden release packaging: clean `dist` before every build, include `LICENSE` and complete publish metadata in every public package, align provider manifest and changelog versions with package versions, and verify packed tarballs plus a consumer smoke install in CI and the release workflow.

## 0.1.1

### Patch Changes

- [#27](https://github.com/tobechi-dev/plughub_/pull/27) [`a6022ec`](https://github.com/tobechi-dev/plughub_/commit/a6022ececd8131dd3254d7f2d010d9302d71043c) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add registry validation tests for capability contracts

## 0.1.0

### Minor Changes

- [#20](https://github.com/tobechi-dev/plughub_/pull/20) [`c5eddae`](https://github.com/tobechi-dev/plughub_/commit/c5eddaec9da7a3724c7ea97df511c3ed45c28659) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add service manifest schema for capabilities and providers
