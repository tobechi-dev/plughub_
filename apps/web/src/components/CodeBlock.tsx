import { Check, Copy, X } from 'lucide-react'
import { cn } from '../lib/cn'
import { copyAnnouncement, useCopy } from '../lib/useCopy'
import { ScrollRegion } from './ui/ScrollRegion'

interface CodeBlockProps {
  code: string
  lang?: string
  title?: string
  variant?: 'panel' | 'doc' | 'bare'
  className?: string
  /** Unique accessible name for the focusable scroll region (repeated samples need this). */
  regionLabel?: string
}

const LANG_LABELS: Record<string, string> = {
  bash: 'shell',
  sh: 'shell',
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  json: 'json',
  jsonc: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  dotenv: '.env',
  text: 'text',
  http: 'http',
}

export function CodeBlock({
  code,
  lang,
  title,
  variant = 'panel',
  className,
  regionLabel,
}: CodeBlockProps) {
  const { copied, failed, copy } = useCopy()
  const label = lang ? (LANG_LABELS[lang] ?? lang) : undefined
  const trimmed = code.replace(/\n$/, '')
  const name = title ?? label ?? 'code'
  const announcement = copyAnnouncement(copied, failed, `${label ?? 'code'} block`)

  const button = (
    <button
      type="button"
      onClick={() => void copy(trimmed)}
      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[4px] border border-white/20 px-2.5 font-mono text-xs text-code-text transition-colors hover:border-signal-bright hover:text-signal-bright"
      aria-label={copied ? 'Copied' : failed ? 'Copy failed. Try again' : `Copy ${name}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-signal-bright" aria-hidden="true" />
      ) : failed ? (
        <X className="h-3.5 w-3.5 text-signal-bright" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {copied ? 'Copied' : failed ? 'Failed' : 'Copy'}
    </button>
  )

  const status = (
    <span role="status" aria-live="polite" className="sr-only">
      {announcement}
    </span>
  )

  if (variant === 'doc') {
    return (
      <div className={cn('doc-code', className)}>
        <div className="doc-code-bar">
          <span>{label ?? 'code'}</span>
          {button}
        </div>
        <ScrollRegion
          label={regionLabel ?? `${label ?? 'text'} code sample`}
          className="code-scroll"
        >
          <pre>
            <code>{trimmed}</code>
          </pre>
        </ScrollRegion>
        {status}
      </div>
    )
  }

  if (variant === 'bare') {
    return (
      <ScrollRegion
        label={regionLabel ?? `${label ?? 'code'} sample`}
        className={cn('code-scroll', className)}
      >
        <pre className="font-mono text-sm leading-6">
          <code>{trimmed}</code>
        </pre>
      </ScrollRegion>
    )
  }

  return (
    <div
      className={cn(
        'surface-dark min-w-0 max-w-full overflow-hidden rounded-[6px] border border-white/15 bg-ink text-code-text',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/12 px-4 py-1.5">
        <span className="min-w-0 truncate font-mono text-xs text-code-muted">{name}</span>
        {button}
      </div>
      <ScrollRegion label={regionLabel ?? `${name} code sample`} className="code-scroll">
        <pre className="min-w-max px-4 py-4 font-mono text-sm leading-6">
          <code>{trimmed}</code>
        </pre>
      </ScrollRegion>
      {status}
    </div>
  )
}
