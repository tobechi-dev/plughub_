# @plughub_/provider-storage-s3

## 0.2.0

### Minor Changes

- [#125](https://github.com/tobechi-dev/plughub_/pull/125) [`386d2f9`](https://github.com/tobechi-dev/plughub_/commit/386d2f9a10f479a968fbb6cb5d39c21a9db70997) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Complete and harden the S3 storage provider: return upload metadata, support bounded presigned URL expiry, add `close()`/`destroy()`/`dispose()` cleanup, validate configuration and bucket/key/body/content-type inputs in both env and direct factory paths with `S3_*` error labels, and document the in-process API versus the future OpenAPI surface.

### Patch Changes

- [#121](https://github.com/tobechi-dev/plughub_/pull/121) [`847db1c`](https://github.com/tobechi-dev/plughub_/commit/847db1cfa12c5a406a5a5fad2a060e6d91c8800b) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Make generated provider scaffolds self-contained and private: inline tsconfigs, per-provider docs/config/instructions, runnable smoke tests, clean-room CI verification, and remove Resend's stray Mailpit compose file. Add the missing S3 README and `.env.example`.

- [#126](https://github.com/tobechi-dev/plughub_/pull/126) [`7ba6827`](https://github.com/tobechi-dev/plughub_/commit/7ba6827c887bd195abd9fe33d3077a50f06d9a29) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Harden release packaging: clean `dist` before every build, include `LICENSE` and complete publish metadata in every public package, align provider manifest and changelog versions with package versions, and verify packed tarballs plus a consumer smoke install in CI and the release workflow.

## 0.1.0

### Minor Changes

- [#46](https://github.com/tobechi-dev/plughub_/pull/46) [`fdb7c9e`](https://github.com/tobechi-dev/plughub_/commit/fdb7c9e22e88a4e433fc4f3f22871abbcd76a21d) Thanks [@tobechi-dev](https://github.com/tobechi-dev)! - Add S3 provider for the storage capability
