import { Check, Copy } from 'lucide-react'
import { cn } from '../lib/cn'
import { useCopy } from '../lib/useCopy'

interface CopyCommandProps {
  command: string
  tone?: 'dark' | 'light' | 'inline'
  size?: 'sm' | 'md'
  className?: string
}

export function CopyCommand({ command, tone = 'dark', size = 'md', className }: CopyCommandProps) {
  const { copied, copy } = useCopy()

  return (
    <div
      className={cn(
        'group flex min-w-0 max-w-full items-stretch overflow-hidden rounded-lg border font-mono',
        tone === 'dark' && 'border-white/10 bg-[#10130f] text-[#e8eadf]',
        tone === 'light' && 'border-rule bg-paper-2 text-ink',
        tone === 'inline' && 'border-rule bg-transparent text-ink',
        className,
      )}
    >
      <div
        className={cn(
          'flex min-w-0 flex-1 items-center px-3 sm:px-3.5',
          size === 'sm'
            ? 'py-2 text-[11.5px] sm:text-[12.5px]'
            : 'py-2.5 text-[12px] sm:py-3 sm:text-[13.5px]',
        )}
      >
        <code
          className={cn(
            // Wrap long commands instead of clipping them in narrow cards.
            'block min-w-0 max-w-full whitespace-pre-wrap break-words',
            tone === 'dark' ? 'text-[#e8eadf]' : 'text-ink',
          )}
        >
          <span className={cn('select-none', tone === 'dark' ? 'text-accent' : 'text-muted')}>
            ${' '}
          </span>
          {command}
        </code>
      </div>
      <button
        type="button"
        onClick={() => void copy(command)}
        aria-label={copied ? 'Copied to clipboard' : `Copy command: ${command}`}
        className={cn(
          'flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 border-l px-3 text-[10.5px] uppercase tracking-[0.14em] transition-colors sm:min-h-0 sm:min-w-0',
          tone === 'dark'
            ? 'border-white/10 text-white/50 hover:bg-accent hover:text-ink'
            : 'border-rule text-muted hover:bg-ink hover:text-paper',
        )}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  )
}
