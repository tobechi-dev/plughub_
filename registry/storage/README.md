# Storage Capability

Store and retrieve objects in S3-compatible object storage.

## Current delivery: in-process only

Storage is currently an in-process service. No provider ships an HTTP server, `dev`
script, or `start` script. Import `createStorageService` and `loadConfig` from
`@plughub_/provider-storage-s3`, or from a generated scaffold after building it with
`pnpm build`: import `./backend/storage/dist/index.js` from plain Node, or use a
TypeScript runner/build setup that resolves `./backend/storage/src/index.js` to
`src/index.ts`. The generated `package.json` is a private local package, not a
publishable npm package.

## Operations

| Operation                                     | Purpose                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| `uploadFile(bucket, key, body, contentType?)` | Upload a `Buffer` or `Uint8Array` and return key/bucket/ETag/version metadata |
| `getDownloadUrl(bucket, key, options?)`       | Return a presigned `GET` URL with a configurable, bounded lifetime            |
| `deleteFile(bucket, key)`                     | Delete an object using S3's idempotent delete semantics                       |
| `close()` / `destroy()` / `dispose()`         | Destroy the underlying S3 client and release resources                        |

The S3 implementation validates buckets, keys, bodies, content types, expiry values,
and configuration before calling the SDK. Errors are typed as `StorageError`. See the
[S3 provider README](./providers/s3/README.md) for configuration, validation rules,
content-type and overwrite behavior, IAM permissions, and local MinIO testing.

## HTTP contract (future, non-normative)

[`openapi.yaml`](./openapi.yaml) describes a possible future HTTP surface under
`/buckets/{bucket}/objects`. It is marked `x-plughub-status: future` and is not served
by any provider today. Do not build against those HTTP paths yet; the implemented API
is the in-process `StorageService` above.

## Providers

- [`s3`](./providers/s3/README.md) — S3-compatible object storage (AWS, MinIO, R2)

## Files

- [`capability.yaml`](./capability.yaml) — capability manifest
- [`openapi.yaml`](./openapi.yaml) — future, non-normative HTTP surface
- [`providers/s3`](./providers/s3/) — S3 provider package and source
