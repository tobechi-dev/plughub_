# @plughub_/email

Canonical email capability runtime for Plughub. It ships the schemas, errors, bounded in-memory status store, service orchestration, and provider-authoring contracts shared by email providers and applications.

## Installation

```bash
npm install @plughub_/email
```

For a working provider, install `@plughub_/email` together with a provider package such as `@plughub_/provider-email-resend` or `@plughub_/provider-email-smtp`. The canonical package has one runtime dependency: `zod`.

## Application API (`@plughub_/email`)

```ts
import {
  createInMemoryStore,
  createEmailServiceFromTransport,
  EmailError,
  isEmailError,
  type EmailService,
} from '@plughub_/email'
```

- **Service:** `EmailService`, `EmailServiceOptions`, `createEmailServiceFromTransport(transport, options)`.
- **Store:** `EmailStore`, `InMemoryStoreOptions`, `InMemoryEmailStore`, `createInMemoryStore`, `DEFAULT_STORE_MAX_ENTRIES` (1000), `DEFAULT_STORE_TTL_MS` (24 hours).
- **Errors:** `EmailError`, `EmailErrorCode`, `EmailErrorOptions`, `EmailValidationIssue`, `isEmailError`.
- **Schemas and types:** `EmailAddressSchema`, `AttachmentSchema`, `EmailStatusSchema`, `SendEmailInputSchema`, `SendEmailResultSchema`, `EmailRecordSchema`, `ErrorSchema`, `EmailAddress`, `Attachment`, `EmailStatus`, `SendEmailInput`, `SendEmailResult`, `EmailRecord`, `SendEmailOptions`, `SendEmailOptionsInput`.

`createEmailServiceFromTransport(transport, options)` validates input before calling the transport, rejects pre-aborted signals, maps provider responses to a stored `sent` record with the injected clock, and rejects blank or non-string provider ids as `provider_invalid_response`. The default store is bounded to 1000 entries with a 24-hour TTL; it is process-local memory holding only `sent` records. It does not receive delivery events, and it does not persist across processes or restarts.

The canonical package does **not** include an HTTP server, framework adapter, environment loader, or provider-specific transport.

## Provider-author API (`@plughub_/email/provider`)

```ts
import {
  createAdapter,
  formatAddress,
  createRequestSignal,
  runWithRetries,
  trimmedRequiredString,
  type Transport,
  type OutgoingMail,
} from '@plughub_/email/provider'
```

`./provider` exports provider-authoring contracts and helpers:

- **Transport and adapter:** `Transport`, `TransportSendOptions`, `OutgoingMail`, `EmailAdapter`, `AdapterOptions`, `createAdapter`, `formatAddress`.
- **Config helpers:** `trimmedRequiredString`, `trimmedNonWhitespaceString`, `secretRequiredString`, `booleanFromUnknown`, `optionalBooleanFromUnknown`, `boundedInteger`, `formatConfigIssues`, `omitUndefined`, `ZodLikeIssue`.
- **Neutral reliability:** `createRequestSignal`, `RequestSignal`, `runWithRetries`, `RetryOptions`, `DEFAULT_TIMEOUT_MS` (10000), `DEFAULT_RETRY_BASE_DELAY_MS` (200), `MAX_RETRY_DELAY_MS` (5000).

`./provider` is a second export entry of the same package and version. It intentionally does not re-export `EmailError`, schemas, or stores; import those from `@plughub_/email`. HTTP status classification, `Retry-After` parsing, and provider retry defaults belong in individual provider packages, not in the canonical runtime.

## Errors and dependency resolution

`isEmailError(error)` uses `error instanceof EmailError`. Install a single compatible `@plughub_/email` version in your dependency tree (normally resolved through compatible ranges) so errors thrown by providers and adapters share the same class identity. If incompatible duplicate copies of `@plughub_/email` are installed, an error created by one copy will not satisfy `instanceof` from another copy; deduplicate or align versions with your package manager. There is no structural/duck-typed fallback.

## Relationship to providers and HTTP adapters

- Provider packages (`@plughub_/provider-email-resend`, `@plughub_/provider-email-smtp`) depend on `@plughub_/email` and expose config-aware `createEmailService(config, options)` factories.
- Optional HTTP integration lives in `@plughub_/email-hono`, which exports `createEmailApp(service)` and returns a Hono app. That package is not a production-hardened public gateway and does not start a Node server; app-owned bootstrap code handles listening and shutdown.
- `@plughub_/backkit` can generate thin package-based project glue; it is optional and does not copy canonical or provider runtime source.

See the repository migration guide (`docs/email-packages-migration.md`) for upgrades from provider `createServer` or legacy source-copy projects.
