import { Check } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import { CodeBlock } from './CodeBlock'

type Mode = 'http' | 'packages'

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

  return (
    <div className="rounded-xl border border-rule bg-paper-2">
      <div className="flex flex-col gap-3 border-b border-rule p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full min-w-0 rounded-lg border border-rule bg-paper p-1 sm:w-auto">
          {MODES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              className={cn(
                'min-h-11 min-w-0 flex-1 whitespace-normal rounded-md px-1.5 py-1.5 text-center text-[11.5px] font-medium leading-tight transition-colors sm:min-h-0 sm:flex-none sm:whitespace-nowrap sm:px-3.5 sm:text-[12.5px]',
                mode === option.id ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
              aria-pressed={mode === option.id}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted">
          {MODES.find((option) => option.id === mode)?.kicker}
        </p>
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[1.35fr_1fr]">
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

        <div className="min-w-0 flex flex-col justify-between gap-5">
          <div>
            <h3 className="font-display text-xl font-semibold tracking-tight">
              What changes when you swap
            </h3>
            <ul className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-muted">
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
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="border-t border-rule pt-4 text-[12.5px] leading-relaxed text-muted">
            {mode === 'http'
              ? 'Optional HTTP keeps callers on the same contract routes, but moving routes into @plughub_/email-hono does not harden them. Add authentication, authorization, rate limits, body limits, and TLS at the app or reverse-proxy layer.'
              : 'Packages are the runtime; Backkit is an optional installer and glue generator. Storage S3 remains on its legacy source-copy scaffold path (in-process only) pending a separate migration.'}
          </p>
        </div>
      </div>
    </div>
  )
}
