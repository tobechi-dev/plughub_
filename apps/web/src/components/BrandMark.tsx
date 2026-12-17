import { Plug } from 'lucide-react'
import { cn } from '../lib/cn'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-ink text-accent',
        className,
      )}
      aria-hidden="true"
    >
      <Plug className="h-4 w-4" strokeWidth={2.2} />
    </span>
  )
}
