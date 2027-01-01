import { useCallback, useEffect, useRef, useState } from 'react'

const DEFAULT_RESET_MS = 2000

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false
  const previous = document.activeElement
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '0'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
    if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
  }
}

export interface CopyState {
  copied: boolean
  failed: boolean
  copy: (text: string) => Promise<boolean>
}

/**
 * Clipboard feedback that cleans up its own timer and reports failures.
 * Tries the async Clipboard API first, then falls back to a selection copy
 * for insecure contexts and older browsers.
 */
export function useCopy(resetMs = DEFAULT_RESET_MS): CopyState {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (timeout.current) clearTimeout(timeout.current)
    timeout.current = null
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const copy = useCallback(
    async (text: string) => {
      let ok = false

      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          ok = true
        } catch {
          ok = false
        }
      }

      if (!ok) ok = legacyCopy(text)

      clearTimer()
      setStatus(ok ? 'copied' : 'failed')
      timeout.current = setTimeout(() => setStatus('idle'), resetMs)
      return ok
    },
    [clearTimer, resetMs],
  )

  return { copied: status === 'copied', failed: status === 'failed', copy }
}

export function copyAnnouncement(copied: boolean, failed: boolean, noun = 'command'): string {
  if (copied) return `Copied ${noun} to clipboard.`
  if (failed) return `Could not copy ${noun}. Select the text and copy it manually.`
  return ''
}
