# S3 Provider

Store and retrieve files through any S3-compatible object storage service (AWS S3,
MinIO, Cloudflare R2). Implements the [storage capability](../../README.md).

This provider is an in-process TypeScript library. It does not start an HTTP server
and has no `dev` or `start` script.

## Configuration

| Variable               | Required | Description                                      |
| ---------------------- | -------- | ------------------------------------------------ |
| `S3_ENDPOINT`          | yes      | S3-compatible endpoint URL, including the scheme |
| `S3_ACCESS_KEY_ID`     | yes      | Access key ID                                    |
| `S3_SECRET_ACCESS_KEY` | yes      | Secret access key                                |
| `S3_REGION`            | no       | Region name (default `us-east-1`)                |

`loadConfig()` reads and validates `process.env`. It does not load a `.env` file
automatically; load it with your runtime (`node --env-file=.env app.js`) or your
framework, or pass a config object directly to `createStorageService()`.

When you scaffold this provider, the CLI creates `backend/storage/.env` from
`.env.example`. Edit the values there before calling `loadConfig()`.

## In-process usage

From the npm package:

```ts
import { createStorageService, loadConfig } from '@plughub_/provider-storage-s3'

const storage = createStorageService(loadConfig())

await storage.uploadFile('uploads', 'hello.txt', Buffer.from('hello'), 'text/plain')
const url = await storage.getDownloadUrl('uploads', 'hello.txt')
await storage.deleteFile('uploads', 'hello.txt')
```

From a generated scaffold, import from `./backend/storage/src/index.js` instead.
You can also pass a config object directly:

```ts
const storage = createStorageService({
  endpoint: 'http://localhost:9000',
  accessKeyId: 'minioadmin',
  secretAccessKey: 'minioadmin',
  region: 'us-east-1',
})
```

## Operations

- `uploadFile(bucket, key, body, contentType?)` uploads a `Buffer` or `Uint8Array`.
  `contentType` is passed through to S3 when provided.
- `getDownloadUrl(bucket, key)` returns a presigned `GET` URL that expires after 3600
  seconds.
- `deleteFile(bucket, key)` deletes an object.

The S3 client always uses path-style addressing (`forcePathStyle: true`), which works
with MinIO and other S3-compatible services. The service does not expose listing,
metadata, or streaming APIs.

## Local testing

Point `S3_ENDPOINT` at any S3-compatible service. For local development, the
`.env.example` values match a default MinIO instance:

```bash
docker run --rm -p 9000:9000 \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data
```

There is no bundled `docker-compose.yml` for this provider.
