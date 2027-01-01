import { cn } from '../../lib/cn'

type Variant = 'primary' | 'secondary' | 'signal' | 'outline-dark'
type Size = 'sm' | 'md'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-[4px] font-medium transition-colors'

const VARIANTS: Record<Variant, string> = {
  primary: 'border border-ink bg-ink text-paper hover:bg-ink-2',
  secondary: 'border border-rule-strong bg-paper-2 text-ink hover:border-ink hover:bg-paper',
  signal:
    'border border-signal bg-signal font-semibold text-ink hover:border-signal-bright hover:bg-signal-bright',
  'outline-dark':
    'border border-white/25 bg-transparent text-code-text hover:border-signal-bright hover:text-signal-bright',
}

const SIZES: Record<Size, string> = {
  sm: 'min-h-10 px-3 text-sm',
  md: 'min-h-11 px-4 text-sm',
}

export function buttonClass({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: Variant
  size?: Size
  className?: string
} = {}): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className)
}
