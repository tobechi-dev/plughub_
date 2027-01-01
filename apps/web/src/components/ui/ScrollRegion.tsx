// biome-ignore-all lint/a11y/noNoninteractiveTabindex: horizontal scroll regions must be keyboard focusable
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

/**
 * A labelled, keyboard-focusable overflow region for code and wide tables.
 * Without tabIndex, keyboard users cannot scroll content that overflows.
 */
export function ScrollRegion({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={label} tabIndex={0} className={cn('outline-offset-2', className)}>
      {children}
    </section>
  )
}
