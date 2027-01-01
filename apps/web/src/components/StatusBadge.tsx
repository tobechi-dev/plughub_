import { cn } from '../lib/cn'
import type { ManifestStatus } from '../lib/registry-types'

const DOT_STYLES: Record<ManifestStatus, string> = {
  experimental: 'bg-amber-500',
  beta: 'bg-sky-500',
  stable: 'bg-emerald-600',
}

export function StatusBadge({
  status,
  tone = 'light',
  className,
}: {
  status: ManifestStatus
  tone?: 'light' | 'dark'
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-[3px] border px-2 py-1 font-mono text-xs leading-none',
        tone === 'dark'
          ? 'border-white/20 bg-ink-2 text-code-text'
          : 'border-rule-strong/60 bg-paper-2 text-ink',
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_STYLES[status])} aria-hidden="true" />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}
