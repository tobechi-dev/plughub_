# S3 Provider

Store and retrieve files through any S3-compatible object storage service (AWS S3,
MinIO, Cloudflare R2). Implements the Plughub storage capability (`storage`).

This provider is an in-process TypeScript library. It does not start an HTTP server
and has no `dev` or `start` script.

## Configuration

| Variable                    | Required | Description                                                          |
| --------------------------- | -------- | -------------------------------------------------------------------- |
| `S3_ENDPOINT`               | yes      | S3-compatible endpoint URL, including `http://` or `https://`        |
| `S3_ACCESS_KEY_ID`          | yes      | Access key ID                                                        |
| `S3_SECRET_ACCESS_KEY`      | yes      | Secret access key                                                    |
| `S3_REGION`                 | no       | Region name (default `us-east-1`)                                    |
| `S3_PRESIGN_EXPIRY_SECONDS` | no       | Default presigned URL lifetime in seconds (1–604800, default `3600`) |

`loadConfig()` reads and validates `process.env`. It does not load a `.env` file
automatically; load it with your runtime (`node --env-file=.env app.js`) or your
framework, or pass a config object directly to `createStorageService()`.

When you scaffold this provider, the CLI creates `backend/storage/.env` from
`.env.example`. Edit the values there before calling `loadConfig()`.

`loadConfig()` and the direct `createStorageService()` factory use the same schema
and validate at construction: the endpoint must be an `http://` or `https://` URL,
credentials must be non-empty, the region must not contain whitespace, and the
presign expiry must be an integer from `1` to `604800`. Configuration errors name the
corresponding `S3_*` variable. Treat endpoint configuration as trusted operator input
and never accept it from untrusted users.

## In-process usage

From the npm package:

```ts
import { createStorageService, loadConfig } from '@plughub_/provider-storage-s3'

const storage = createStorageService(loadConfig())

try {
  const uploaded = await storage.uploadFile(
    'uploads',
    'hello.txt',
    Buffer.from('hello'),
    'text/plain',
  )
  console.log(uploaded.etag)

  const url = await storage.getDownloadUrl('uploads', 'hello.txt', {
    expiresInSeconds: 600,
  })
  await storage.deleteFile('uploads', 'hello.txt')
} finally {
  storage.close()
}
```

From a generated scaffold, build it first with `pnpm build` (or your package
manager's equivalent) inside `backend/storage` and import the compiled entry point from
`./backend/storage/dist/index.js`. With a TypeScript runner or build setup that resolves
NodeNext-style specifiers, `./backend/storage/src/index.js` resolves to the generated
`src/index.ts` source. The scaffold has no `dev` or `start` script.

You can also pass a config object directly; `region` and `presignExpiresInSeconds`
are optional:

```ts
const storage = createStorageService({
  endpoint: 'http://localhost:9000',
  accessKeyId: 'minioadmin',
  secretAccessKey: 'minioadmin',
})
```

## Operations

### `uploadFile(bucket, key, body, contentType?)`

Uploads a `Buffer` or `Uint8Array` (including an empty buffer). Returns
`{ bucket, key, etag?, versionId?, contentType }`, where `etag` and `versionId` come
from the S3 response when the service provides them. The returned `contentType` is the
value sent to S3.

`contentType` must be 1–255 printable ASCII characters and defaults to
`application/octet-stream` when omitted. The request explicitly sends that default to
S3. Uploads overwrite an existing key with last-writer-wins semantics; there is no
conditional write or conflict check.

### `getDownloadUrl(bucket, key, options?)`

Returns a presigned `GET` URL. The lifetime defaults to `3600` seconds (the
`S3_PRESIGN_EXPIRY_SECONDS` value, or `presignExpiresInSeconds` in a direct config).
Pass `{ expiresInSeconds }` to override it per call; the value must be an integer
from `1` to `604800` (7 days). Invalid values throw `StorageError` with code
`invalid_expiry` before signing.

Presigning does not check whether the object exists. Anyone with the URL can read the
object until it expires, so treat it as a bearer credential and keep lifetimes short.

### `deleteFile(bucket, key)`

Deletes an object. Deleting a missing key follows S3's idempotent delete behavior and
succeeds. The service does not expose listing, metadata lookup, streaming, or
multipart APIs.

### `close()`, `destroy()`, and `dispose()`

These are synchronous aliases that destroy the underlying `S3Client` and release its
resources. Call one when your application shuts down; operations after closing may
fail. Do not call them between requests.

## Input validation and errors

`validateBucket` and `validateKey` reject unsafe inputs before any S3 request is made.
Bucket names must be 3–63 lowercase letters, numbers, dots, or hyphens, start and end
with a letter or number, and contain no adjacent dots or IP-address-like names. Keys
must be non-empty, at most 1024 UTF-8 bytes, and must not contain control characters,
backslashes, leading `/`, empty path segments (`//`), or `.`/`..` path segments. Keys
are opaque S3 object names, not filesystem paths; spaces, Unicode, `#`, `?`, and `%`
are allowed as literal key characters.

Invalid config, buckets, keys, bodies, content types, and expiries throw `StorageError`
with a stable `code` (`configuration_error`, `invalid_bucket`, `invalid_key`,
`invalid_body`, `invalid_content_type`, or `invalid_expiry`). Errors returned by the
S3 SDK for service or network failures propagate unchanged.

## Addressing and IAM permissions

The S3 client always uses path-style addressing (`forcePathStyle: true`), which works
with MinIO and other S3-compatible services. The credentials need these permissions
on the target bucket and key prefix:

- `s3:PutObject` for `uploadFile`
- `s3:GetObject` for `getDownloadUrl` and the presigned downloads
- `s3:DeleteObject` for `deleteFile`

## Exports

The package entry point exports `createStorageService`, `loadConfig`,
`StorageError`, `isStorageError`, `StorageErrorCode`, `S3ConfigSchema`,
`resolveS3Config`, the defaults `DEFAULT_REGION`, `DEFAULT_PRESIGN_EXPIRY_SECONDS`,
`MIN_PRESIGN_EXPIRY_SECONDS`, and `MAX_PRESIGN_EXPIRY_SECONDS`, the validators
`validateBucket` and `validateKey`, and the types `S3Config`, `ResolvedS3Config`,
`StorageService`, `UploadFileResult`, and `GetDownloadUrlOptions`.

## Local testing

Point `S3_ENDPOINT` at any S3-compatible service. For local development, the
`.env.example` values match a default MinIO instance:

```bash
docker run --rm -p 9000:9000 \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data
```

Create the bucket you want to use in MinIO before uploading to it. There is no bundled
`docker-compose.yml` for this provider.
