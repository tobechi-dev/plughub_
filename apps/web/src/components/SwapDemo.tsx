import { Check } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import { CodeBlock } from './CodeBlock'

type Mode = 'http' | 'library'

const HTTP_SNIPPET = `// src/welcome.ts
// This file does not change when the provider changes.
await fetch('http://localhost:8787/emails', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    from: { address: 'you@example.com' },
    to: [{ address: 'dev@example.com' }],
    subject: 'Welcome',
    text: 'Sent through the email contract.',
  }),
})`

const RESEND_SNIPPET = `// provider: resend
import { createEmailService } from '@plughub_/provider-email-resend'
// From a built scaffold instead?
// import { createEmailService } from './backend/email/dist/index.js'

const email = createEmailService({
  apiKey: process.env.RESEND_API_KEY!,
})`

const SMTP_SNIPPET = `// provider: smtp
import { createEmailService } from '@plughub_/provider-email-smtp'
// From a built scaffold instead?
// import { createEmailService } from './backend/email/dist/index.js'

const email = createEmailService({
  host: process.env.SMTP_HOST!,
  port: Number(process.env.SMTP_PORT),
  user: process.env.SMTP_USER!,
  password: process.env.SMTP_PASSWORD!,
})`

const MODES: { id: Mode; label: string; kicker: string }[] = [
  { id: 'http', label: 'HTTP service', kicker: 'Scaffold · contract-only callers' },
  { id: 'library', label: 'In-process library', kicker: 'Scaffold or npm · no second process' },
]

export function SwapDemo() {
  const [mode, setMode] = useState<Mode>('http')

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
            <CodeBlock
              code={HTTP_SNIPPET}
              lang="ts"
              title="Scaffolded service caller (src/welcome.ts)"
            />
          ) : (
            <>
              <CodeBlock code={RESEND_SNIPPET} lang="ts" title="Resend configuration" />
              <CodeBlock code={SMTP_SNIPPET} lang="ts" title="SMTP configuration" />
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
                    'Regenerate backend/email with add --provider smtp --force (or remove it and scaffold again).',
                    'Set the new provider values in backend/email/.env; --force saves the old .env as .env.bak.',
                    'Restart the scaffolded service on port 8787.',
                    'The calling code above stays exactly the same.',
                  ]
                : [
                    'Scaffolded source: regenerate backend/email with --force for the other provider, update the config values, and rebuild. The import path stays ./backend/email/dist/index.js.',
                    'npm package: install the other provider package, change the import specifier, and update the environment variables.',
                    'Request and response method shapes stay the same; the provider config type does not.',
                    'Rebuild and redeploy. A package swap is recorded in package.json and your lockfile.',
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
              ? 'Both scaffolded email providers expose the same HTTP routes and request/response shapes; npm email packages never start an HTTP server. That is the seam — not a claim that their internals are identical.'
              : 'Scaffolded source and npm packages expose the same in-process service factories. The provider configuration type remains part of the dependency — the honest cost of skipping the extra process.'}
          </p>
        </div>
      </div>
    </div>
  )
}
