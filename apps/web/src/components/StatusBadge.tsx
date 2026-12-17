import type { ManifestStatus } from '../lib/registry-types'
import { statusLabel } from '../lib/registry'
import { cn } from '../lib/cn'

const STATUS_STYLES: Record<ManifestStatus, string> = {
  experimental: 'border-amber-300/60 bg-amber-100/70 text-amber-900',
  beta: 'border-sky-300/60 bg-sky-100/70 text-sky-900',
  stable: 'border-emerald-300/60 bg-emerald-100/70 text-emerald-900',
}

const DOT_STYLES: Record<ManifestStatus, string> = {
  experimental: 'bg-amber-500',
  beta: 'bg-sky-500',
  stable: 'bg-emerald-500',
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
  if (tone === 'dark') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-white/70',
          className,
        )}
      >
        <span className={cn('h-1.5 w-1.5 rounded-full', DOT_STYLES[status])} />
        {statusLabel(status)}
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em]',
        STATUS_STYLES[status],
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_STYLES[status])} />
      {statusLabel(status)}
    </span>
  )
}
