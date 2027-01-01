import { Check } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import { CodeBlock } from './CodeBlock'

type Mode = 'packages' | 'http'

const HTTP_SNIPPET = `// App-owned HTTP bootstrap (SEC-02 remains open)
import { serve } from '@hono/node-server'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const service = createEmailService(loadConfig())
const app = createEmailApp(service)

serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 8787 })`

const RESEND_SNIPPET = `// provider: resend
import { createEmailService } from '@plughub_/provider-email-resend'

const email = createEmailService({
  apiKey: process.env.RESEND_API_KEY!,
})`

const SMTP_SNIPPET = `// provider: smtp
import { createEmailService } from '@plughub_/provider-email-smtp'

const email = createEmailService({
  host: process.env.SMTP_HOST!,
  port: Number(process.env.SMTP_PORT),
  user: process.env.SMTP_USER!,
  password: process.env.SMTP_PASSWORD!,
})`

const MODES: { id: Mode; label: string; kicker: string }[] = [
  { id: 'packages', label: 'In-process packages', kicker: 'Package-first · no HTTP process' },
  { id: 'http', label: 'Optional Hono HTTP', kicker: 'App-owned server · SEC-02 open' },
]

export function SwapDemo() {
  const [mode, setMode] = useState<Mode>('packages')
  const active = MODES.find((option) => option.id === mode) ?? MODES[0]

  return (
    <div className="sheet overflow-hidden rounded-[6px]">
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <fieldset
          aria-label="Calling mode"
          className="m-0 flex w-full min-w-0 flex-col gap-1 rounded-[4px] border border-rule bg-paper p-1 sm:inline-flex sm:w-auto sm:flex-row"
        >
          {MODES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              className={cn(
                'min-h-10 min-w-0 rounded-[3px] px-3.5 text-sm font-medium transition-colors sm:flex-none',
                mode === option.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
              aria-pressed={mode === option.id}
            >
              {option.label}
            </button>
          ))}
        </fieldset>
        <p className="font-mono text-xs text-muted">{active.kicker}</p>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0 space-y-4">
          {mode === 'http' ? (
            <CodeBlock code={HTTP_SNIPPET} lang="ts" title="App-owned Hono server" />
          ) : (
            <>
              <CodeBlock code={RESEND_SNIPPET} lang="ts" title="Resend provider package" />
              <CodeBlock code={SMTP_SNIPPET} lang="ts" title="SMTP provider package" />
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-6">
          <div>
            <h3 className="display-3">What changes when you swap</h3>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
              {(mode === 'http'
                ? [
                    'Install the other provider package and update environment variables; the routes stay POST /emails, GET /emails/:id, and GET /health.',
                    'Providers no longer export createServer. @plughub_/email-hono exports createEmailApp(service): Hono, and your app owns serve(), host, and shutdown.',
                    'The adapter is service-only: it adds no listener, PORT handling, auth, rate limiting, body-size limit, or TLS. SEC-02 remains open.',
                    'Keep one compatible @plughub_/email copy so EmailError and types keep shared identity.',
                  ]
                : [
                    'Install @plughub_/email plus the selected provider package; calls to sendEmail and getEmailStatus keep the same shapes.',
                    'Swapping changes the provider package specifier, environment variables, and config type. Canonical types, schemas, and EmailError stay with @plughub_/email.',
                    'Use @plughub_/email/provider to implement a custom Transport and createEmailServiceFromTransport(transport).',
                    'Backkit glue is optional: backkit add email generates an in-process package project, while --http explicitly adds an app-owned HTTP bootstrap with guardrails and warnings.',
                  ]
              ).map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="border-t border-rule pt-4 text-sm leading-relaxed text-muted">
            {mode === 'http'
              ? 'Optional HTTP keeps callers on the same contract routes, but moving routes into @plughub_/email-hono does not harden them. Add authentication, authorization, rate limits, body limits, and TLS at the app or reverse-proxy layer.'
              : 'Packages are the runtime; Backkit is an optional installer and glue generator. Storage S3 remains on its legacy source-copy scaffold path (in-process only) pending a separate migration.'}
          </p>
        </div>
      </div>
    </div>
  )
}
