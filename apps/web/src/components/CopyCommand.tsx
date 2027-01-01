import { Check, Copy, X } from 'lucide-react'
import { cn } from '../lib/cn'
import { copyAnnouncement, useCopy } from '../lib/useCopy'

interface CopyCommandProps {
  command: string
  tone?: 'dark' | 'light' | 'inline'
  size?: 'sm' | 'md'
  className?: string
}

export function CopyCommand({ command, tone = 'dark', size = 'md', className }: CopyCommandProps) {
  const { copied, failed, copy } = useCopy()
  const announcement = copyAnnouncement(copied, failed)

  return (
    <div
      className={cn(
        'flex min-w-0 max-w-full items-stretch overflow-hidden rounded-[4px] border font-mono',
        tone === 'dark' && 'surface-dark border-white/15 bg-ink-2 text-code-text',
        tone === 'light' && 'border-rule-strong/70 bg-paper-2 text-ink',
        tone === 'inline' && 'border-rule bg-transparent text-ink',
        className,
      )}
    >
      <div
        className={cn(
          'flex min-w-0 flex-1 items-center px-3 text-sm leading-5 sm:px-3.5',
          size === 'sm' ? 'py-2' : 'py-2.5',
        )}
      >
        <code className="block min-w-0 max-w-full whitespace-pre-wrap break-words text-left">
          <span
            aria-hidden="true"
            className={cn(
              'select-none',
              tone === 'dark' ? 'text-signal-bright' : 'text-signal-deep',
            )}
          >
            ${' '}
          </span>
          {command}
        </code>
      </div>
      <button
        type="button"
        onClick={() => void copy(command)}
        aria-label={
          copied ? 'Copied' : failed ? 'Copy failed. Try again' : `Copy command: ${command}`
        }
        className={cn(
          'flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 border-l px-3 font-mono text-xs transition-colors',
          tone === 'dark'
            ? 'border-white/15 text-code-text hover:bg-signal hover:text-ink'
            : 'border-rule text-ink hover:bg-ink hover:text-paper',
          copied && (tone === 'dark' ? 'text-signal-bright' : 'text-signal-deep'),
          failed && (tone === 'dark' ? 'text-signal-bright' : 'text-signal-deep'),
        )}
      >
        {copied ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : failed ? (
          <X className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{copied ? 'Copied' : failed ? 'Failed' : 'Copy'}</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  )
}
