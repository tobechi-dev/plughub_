import { useCallback, useEffect, useRef, useState } from 'react'

const DEFAULT_RESET_MS = 1600

export interface CopyState {
  copied: boolean
  copy: (text: string) => Promise<boolean>
}

/**
 * Clipboard feedback that cleans up its own timer. Copy failures return false
 * instead of throwing, because a blocked clipboard should never break the UI.
 */
export function useCopy(resetMs = DEFAULT_RESET_MS): CopyState {
  const [copied, setCopied] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timeout.current) clearTimeout(timeout.current)
    }
  }, [])

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        return false
      }

      setCopied(true)
      if (timeout.current) clearTimeout(timeout.current)
      timeout.current = setTimeout(() => setCopied(false), resetMs)
      return true
    },
    [resetMs],
  )

  return { copied, copy }
}
