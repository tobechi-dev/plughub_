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
  const active = MODES.find((option) => option.id === mode) ?? MODES[0]

  return (
    <div className="sheet overflow-hidden rounded-[6px]">
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <fieldset
          aria-label="Calling mode"
          className="m-0 inline-flex w-full min-w-0 rounded-[4px] border border-rule bg-paper p-1 sm:w-auto"
        >
          {MODES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              className={cn(
                'min-h-10 min-w-0 flex-1 whitespace-nowrap rounded-[3px] px-3.5 text-sm font-medium transition-colors sm:flex-none',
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

        <div className="flex min-w-0 flex-col justify-between gap-6">
          <div>
            <h3 className="display-3">What changes when you swap</h3>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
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
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="border-t border-rule pt-4 text-sm leading-relaxed text-muted">
            {mode === 'http'
              ? 'Both scaffolded email providers expose the same HTTP routes and request/response shapes; npm email packages never start an HTTP server. That is the seam — not a claim that their internals are identical.'
              : 'Scaffolded source and npm packages expose the same in-process service factories. The provider configuration type remains part of the dependency — the cost of skipping the extra process.'}
          </p>
        </div>
      </div>
    </div>
  )
}
