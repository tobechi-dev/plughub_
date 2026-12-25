# Basic API Example

A minimal Express API that sends email in-process with the generated Resend provider in `backend/email/`. It does not run the scaffolded email HTTP service and does not use Mailpit or SMTP.

## Run it

Install workspace dependencies from the repository root, then start the example:

```bash
pnpm install
pnpm --filter basic-api-example dev
```

The server listens on http://localhost:3000. The example constructs the Resend provider directly in `src/index.ts` with an `apiKey` value; use your own Resend API key there (or load it from the environment) and never commit a real key. The example sends from `onboarding@resend.dev`, which Resend restricts on the free tier; verify a domain in Resend before sending from your own address.

Send a request:

```bash
curl -X POST http://localhost:3000/welcome \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com"}'
```

A successful response is `{ "success": true, "messageId": "..." }`. A missing recipient returns `400`; a provider error returns `500` with an error string.

## Generated provider

`backend/email/` is a Resend scaffold copied by the `backkit` CLI from the Plughub registry. It is the source of the in-process `createEmailService` used by `src/index.ts`, and it has no `docker-compose.yml`. See its `README.md` for the provider configuration and API. The example runs with `tsx`, which resolves the generated source's NodeNext-style `.js` imports to `src/*.ts`. The example's `package.json` provides the dependencies used by the generated source, and the example tsconfig excludes the scaffold's `tests/` directory from the example-wide typecheck.
