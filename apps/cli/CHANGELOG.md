# @plughub_/backkit

## 0.2.0

### Minor Changes

- [#121](https://github.com/tobechi-dev/plughub_/pull/121) [`847db1c`](https://github.com/tobechi-dev/plughub_/commit/847db1cfa12c5a406a5a5fad2a060e6d91c8800b) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Make generated provider scaffolds self-contained and private: inline tsconfigs, per-provider docs/config/instructions, runnable smoke tests, clean-room CI verification, and remove Resend's stray Mailpit compose file. Add the missing S3 README and `.env.example`.

- [#124](https://github.com/tobechi-dev/plughub_/pull/124) [`5414d9f`](https://github.com/tobechi-dev/plughub_/commit/5414d9f5f786861286722e757d5cd66bd7b26498) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Fix CLI automation and state handling: read `--version` from the package manifest, fail non-interactive `init` and `add` before partial writes, emit structured JSON errors on stderr, regenerate targets cleanly with `--force` (preserving or backing up `.env`), keep root metadata in sync, detect package managers from ancestor lockfiles, and reject invalid `BACKKIT_REGISTRY` overrides.

### Patch Changes

- [#125](https://github.com/tobechi-dev/plughub_/pull/125) [`386d2f9`](https://github.com/tobechi-dev/plughub_/commit/386d2f9a10f479a968fbb6cb5d39c21a9db70997) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Complete and harden the S3 storage provider: return upload metadata, support bounded presigned URL expiry, add `close()`/`destroy()`/`dispose()` cleanup, validate configuration and bucket/key/body/content-type inputs in both env and direct factory paths with `S3_*` error labels, and document the in-process API versus the future OpenAPI surface.

- [#126](https://github.com/tobechi-dev/plughub_/pull/126) [`7ba6827`](https://github.com/tobechi-dev/plughub_/commit/7ba6827c887bd195abd9fe33d3077a50f06d9a29) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Harden release packaging: clean `dist` before every build, include `LICENSE` and complete publish metadata in every public package, align provider manifest and changelog versions with package versions, and verify packed tarballs plus a consumer smoke install in CI and the release workflow.
- Updated dependencies [[`7ba6827`](https://github.com/tobechi-dev/plughub_/commit/7ba6827c887bd195abd9fe33d3077a50f06d9a29)]:
  - @plughub_/core@0.1.2

## 0.1.1

### Patch Changes

- [#73](https://github.com/tobechi-dev/plughub_/pull/73) [`147e90c`](https://github.com/tobechi-dev/plughub_/commit/147e90cb3af93d1ef47e7973960025ab06e4d512) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add the `init` command for interactive capability and provider setup

## 0.0.1

### Patch Changes

- [#33](https://github.com/tobechi-dev/plughub_/pull/33) [`79e5a72`](https://github.com/tobechi-dev/plughub_/commit/79e5a72d03836a181464a3693607efe689a9e533) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add the add command for scaffolding capabilities into a project
