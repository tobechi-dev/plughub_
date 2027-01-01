import { Check, Search, Terminal, X } from 'lucide-react'
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { cn } from '../lib/cn'
import { docs } from '../lib/docs'
import { extractHeadings } from '../lib/markdown'
import { GITHUB_URL, NPM_URL } from '../lib/meta'
import { capabilityEntries, installCommand, libraryInstallCommand } from '../lib/registry'
import { useRouter } from '../lib/router'
import { useCopy } from '../lib/useCopy'

interface PaletteItem {
  id: string
  label: string
  hint?: string
  group: string
  href?: string
  external?: boolean
  command?: string
}

const PAGES: PaletteItem[] = [
  { id: 'page-home', label: 'Home', group: 'Pages', href: '/', hint: 'Overview' },
  { id: 'page-docs', label: 'Documentation', group: 'Pages', href: '/docs', hint: 'All guides' },
  {
    id: 'page-registry',
    label: 'Registry',
    group: 'Pages',
    href: '/registry',
    hint: 'Capabilities and providers',
  },
  {
    id: 'page-community',
    label: 'Community',
    group: 'Pages',
    href: '/docs/community',
    hint: 'Ask and contribute',
  },
  {
    id: 'page-github',
    label: 'GitHub repository',
    group: 'Pages',
    href: GITHUB_URL,
    external: true,
  },
  {
    id: 'page-discussions',
    label: 'Discussions',
    group: 'Pages',
    href: `${GITHUB_URL}/discussions`,
    external: true,
  },
  {
    id: 'page-issues',
    label: 'Issues',
    group: 'Pages',
    href: `${GITHUB_URL}/issues`,
    external: true,
  },
  {
    id: 'page-npm',
    label: '@plughub_/backkit on npm',
    group: 'Pages',
    href: NPM_URL,
    external: true,
  },
]

const DOC_ITEMS: PaletteItem[] = docs.map((doc) => ({
  id: `doc-${doc.slug}`,
  label: doc.title,
  hint: doc.group,
  group: 'Documentation',
  href: `/docs/${doc.slug}`,
}))

const SECTION_ITEMS: PaletteItem[] = docs.flatMap((doc) =>
  extractHeadings(doc.content.replace(/^#\s+.+\n+/, ''))
    .filter((heading) => heading.level === 2)
    .map((heading, index) => ({
      id: `section-${doc.slug}-${index}`,
      label: heading.text.replace(/`/g, ''),
      hint: doc.title,
      group: 'Sections',
      href: `/docs/${doc.slug}#${heading.id}`,
    })),
)

const REGISTRY_ITEMS: PaletteItem[] = capabilityEntries.flatMap((capability) => {
  const main: PaletteItem = {
    id: `cap-${capability.manifest.id}`,
    label: `${capability.manifest.name} capability`,
    hint: capability.manifest.status,
    group: 'Registry',
    href: `/registry#capability-${capability.manifest.id}`,
  }

  const providers: PaletteItem[] = capability.providers.map((provider) => ({
    id: `provider-${capability.manifest.id}-${provider.id}`,
    label: `${provider.name} provider`,
    hint: `${capability.manifest.id} · ${provider.version}`,
    group: 'Registry',
    href: `/registry#provider-${capability.manifest.id}-${provider.id}`,
  }))

  return [main, ...providers]
})

const COMMAND_ITEMS: PaletteItem[] = capabilityEntries.flatMap((capability) =>
  capability.providers.flatMap((provider): PaletteItem[] => {
    const items: PaletteItem[] = [
      {
        id: `cmd-packages-${capability.manifest.id}-${provider.id}`,
        label: libraryInstallCommand(capability.manifest.id, provider.id),
        hint: `Packages · ${provider.name}`,
        group: 'Commands',
        command: libraryInstallCommand(capability.manifest.id, provider.id),
      },
      {
        id: `cmd-backkit-${capability.manifest.id}-${provider.id}`,
        label: installCommand(capability.manifest.id, provider.id),
        hint:
          capability.manifest.id === 'email'
            ? `Optional Backkit glue (in-process) · ${provider.name}`
            : `Legacy source-copy scaffold · ${provider.name}`,
        group: 'Commands',
        command: installCommand(capability.manifest.id, provider.id),
      },
    ]
    if (capability.manifest.id === 'email') {
      items.push({
        id: `cmd-backkit-http-${capability.manifest.id}-${provider.id}`,
        label: `npx @plughub_/backkit add email --provider ${provider.id} --http`,
        hint: `Optional app-owned HTTP glue · ${provider.name}`,
        group: 'Commands',
        command: `npx @plughub_/backkit add email --provider ${provider.id} --http`,
      })
    }
    return items
  }),
)

const ALL_ITEMS = [...PAGES, ...DOC_ITEMS, ...SECTION_ITEMS, ...REGISTRY_ITEMS, ...COMMAND_ITEMS]

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const { navigate } = useRouter()
  const { copied, failed, copy } = useCopy()

  const restoreFocus = useCallback(() => {
    const target = returnFocusRef.current
    if (
      target &&
      target !== document.body &&
      target !== document.documentElement &&
      target.isConnected &&
      target.getClientRects().length > 0
    ) {
      target.focus()
      return
    }
    const triggers = Array.from(
      document.querySelectorAll<HTMLElement>('[data-palette-trigger], [data-mobile-menu-trigger]'),
    )
    triggers.find((element) => element.getClientRects().length > 0)?.focus()
  }, [])

  const openPalette = useCallback(() => {
    const active = document.activeElement
    returnFocusRef.current = active instanceof HTMLElement ? active : null
    setQuery('')
    setActiveIndex(0)
    setOpen(true)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
    window.requestAnimationFrame(restoreFocus)
  }, [restoreFocus])

  useEffect(() => {
    const onOpenEvent = () => {
      if (!open) openPalette()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (open) close()
        else openPalette()
      }
    }

    window.addEventListener('plughub:open-palette', onOpenEvent)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('plughub:open-palette', onOpenEvent)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [close, open, openPalette])

  useEffect(() => {
    if (!open) return
    const dialog = dialogRef.current
    if (!dialog) return

    if (!dialog.open) dialog.showModal()
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      window.cancelAnimationFrame(frame)
      if (dialog.open) dialog.close()
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return ALL_ITEMS.slice(0, 40)
    return ALL_ITEMS.filter((item) => {
      const haystack = `${item.label} ${item.hint ?? ''} ${item.group}`.toLowerCase()
      return haystack.includes(normalized)
    }).slice(0, 50)
  }, [query])

  useEffect(() => {
    if (activeIndex >= results.length) setActiveIndex(0)
  }, [activeIndex, results.length])

  useEffect(() => {
    if (!open) return
    const active = results[activeIndex]
    if (!active) return
    document.getElementById(`palette-item-${active.id}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open, results])

  const run = useCallback(
    (item: PaletteItem) => {
      if (item.command) {
        void copy(item.command)
        return
      }

      close()
      if (!item.href) return
      if (item.external) {
        window.open(item.href, '_blank', 'noreferrer')
        return
      }
      navigate(item.href)
    },
    [close, copy, navigate],
  )

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return
    const dialog = dialogRef.current
    if (!dialog) return
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex]'),
    ).filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.hasAttribute('disabled') &&
        element.getClientRects().length > 0,
    )
    if (focusables.length === 0) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault()
        last.focus()
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (results.length === 0 ? 0 : (index + 1) % results.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) =>
        results.length === 0 ? 0 : (index - 1 + results.length) % results.length,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = results[activeIndex]
      if (item) run(item)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  if (!open) return null

  const grouped = results.reduce<Record<string, PaletteItem[]>>((groups, item) => {
    const list = groups[item.group] ?? []
    list.push(item)
    groups[item.group] = list
    return groups
  }, {})

  const statusText = copied
    ? 'Copied to clipboard'
    : failed
      ? 'Copy failed. Select the command and copy it manually.'
      : `${results.length} ${results.length === 1 ? 'result' : 'results'}`

  let runningIndex = -1

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search Plughub"
      onKeyDown={handleDialogKeyDown}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) close()
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain border-0 bg-transparent p-0 backdrop:bg-ink/60 backdrop:backdrop-blur-[2px]"
    >
      <div className="mx-auto mb-8 mt-[8vh] flex max-h-[84dvh] w-[min(92vw,44rem)] flex-col overflow-hidden rounded-[8px] border border-rule-strong bg-paper-2 text-ink">
        <div className="flex items-center gap-3 border-b border-rule px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search docs, registry, commands"
            className="h-14 w-full border-0 bg-transparent font-sans text-base text-ink placeholder:text-muted"
            role="combobox"
            aria-label="Search docs, registry, and commands"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="palette-results"
            aria-activedescendant={
              results[activeIndex] ? `palette-item-${results[activeIndex].id}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close search"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[4px] border border-rule text-muted transition-colors hover:border-ink hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          id="palette-results"
          role="listbox"
          aria-label="Search results"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="display-3">No matches</p>
              <p className="mt-1 text-sm text-muted">
                Try “email”, “troubleshooting”, or “provider”.
              </p>
            </div>
          ) : (
            Object.entries(grouped).map(([group, items]) => {
              const groupId = `palette-group-${group.toLowerCase().replace(/\s+/g, '-')}`
              return (
                <fieldset
                  key={group}
                  aria-labelledby={groupId}
                  className="m-0 mb-1 min-w-0 border-0 p-0"
                >
                  <p id={groupId} className="px-3 pb-1 pt-2 font-mono text-xs text-muted">
                    {group}
                  </p>
                  {items.map((item) => {
                    runningIndex += 1
                    const index = runningIndex
                    const active = index === activeIndex
                    return (
                      <button
                        key={item.id}
                        id={`palette-item-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => run(item)}
                        className={cn(
                          'flex w-full items-center justify-between gap-4 rounded-[4px] px-3 py-2.5 text-left transition-colors',
                          active ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {item.command && (
                            <Terminal
                              className={cn(
                                'h-4 w-4 shrink-0',
                                active ? 'text-signal-bright' : 'text-muted',
                              )}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={cn(
                              'truncate text-sm',
                              item.command ? 'font-mono text-[13px]' : 'font-sans',
                            )}
                          >
                            {item.label}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {item.hint && (
                            <span
                              className={cn(
                                'hidden font-mono text-xs sm:inline',
                                active ? 'text-paper/75' : 'text-muted',
                              )}
                            >
                              {item.hint}
                            </span>
                          )}
                          {item.command && copied && active && (
                            <Check className="h-4 w-4 text-signal-bright" aria-hidden="true" />
                          )}
                        </span>
                      </button>
                    )
                  })}
                </fieldset>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-rule bg-paper px-4 py-2.5 font-mono text-xs text-muted">
          <span className="hidden sm:inline">↑↓ navigate · ↵ open · esc close</span>
          <span className="sm:hidden">↑↓ then enter</span>
          <span role="status" aria-live="polite" className={cn(failed && 'text-signal-deep')}>
            {statusText}
          </span>
        </div>
      </div>
    </dialog>
  )
}
