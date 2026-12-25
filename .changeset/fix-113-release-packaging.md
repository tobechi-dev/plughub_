---
"@plughub_/core": patch
"@plughub_/backkit": patch
"@plughub_/provider-email-resend": patch
"@plughub_/provider-email-smtp": patch
"@plughub_/provider-storage-s3": patch
---

Harden release packaging: clean `dist` before every build, include `LICENSE` and complete publish metadata in every public package, align provider manifest and changelog versions with package versions, and verify packed tarballs plus a consumer smoke install in CI and the release workflow.
