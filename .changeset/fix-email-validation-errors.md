---
"@plughub_/provider-email-resend": patch
"@plughub_/provider-email-smtp": patch
---

Validate direct-service configuration and input with exported schemas, report config errors with environment variable names, map documented Resend fields, support SMTP boolean/TLS controls, and return typed `EmailError` failures for provider errors and malformed responses.
