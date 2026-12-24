---
"@plughub_/provider-email-smtp": patch
---

Fix SMTP attachments being base64-encoded twice by passing `encoding: 'base64'` to Nodemailer.
