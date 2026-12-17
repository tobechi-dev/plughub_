import { Check, Copy } from 'lucide-react'
import { cn } from '../lib/cn'
import { useCopy } from '../lib/useCopy'

interface CodeBlockProps {
  code: string
  lang?: string
  title?: string
  variant?: 'panel' | 'doc' | 'bare'
  className?: string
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

export function CodeBlock({ code, lang, title, variant = 'panel', className }: CodeBlockProps) {
  const { copied, copy } = useCopy()
  const label = lang ? (LANG_LABELS[lang] ?? lang) : undefined
  const trimmed = code.replace(/\n$/, '')

  const button = (
    <button
      type="button"
      onClick={() => void copy(trimmed)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors',
        variant === 'doc'
          ? 'border-white/15 bg-white/5 text-white/60 hover:border-accent/50 hover:text-accent'
          : 'border-white/10 bg-white/5 text-white/60 hover:border-accent/50 hover:text-accent',
      )}
      aria-label={copied ? 'Copied' : 'Copy code'}
    >
      {copied ? <Check className="h-3 w-3 text-accent" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )

  if (variant === 'doc') {
    return (
      <div className={cn('doc-code', className)}>
        <div className="doc-code-bar">
          <span>{label ?? 'code'}</span>
          {button}
        </div>
        <pre>
          <code>{trimmed}</code>
        </pre>
      </div>
    )
  }

  if (variant === 'bare') {
    return (
      <pre className={cn('font-mono text-[13px] leading-6', className)}>
        <code>{trimmed}</code>
      </pre>
    )
  }

  return (
    <div
      className={cn(
        'min-w-0 max-w-full overflow-hidden rounded-xl border border-white/10 bg-[#10130f]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/45">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-white/15" />
            <span className="h-2 w-2 rounded-full bg-white/15" />
            <span className="h-2 w-2 rounded-full bg-accent/70" />
          </span>
          <span className="truncate">{title ?? label ?? 'code'}</span>
        </div>
        {button}
      </div>
      <pre className="max-w-full overflow-x-auto overscroll-x-contain px-4 py-4 font-mono text-[13px] leading-6 text-[#e8eadf]">
        <code>{trimmed}</code>
      </pre>
    </div>
  )
}
