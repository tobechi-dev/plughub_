---
"@plughub_/provider-storage-s3": minor
"@plughub_/backkit": patch
---

Complete and harden the S3 storage provider: return upload metadata, support bounded presigned URL expiry, add `close()`/`destroy()`/`dispose()` cleanup, validate configuration and bucket/key/body/content-type inputs in both env and direct factory paths with `S3_*` error labels, and document the in-process API versus the future OpenAPI surface.
