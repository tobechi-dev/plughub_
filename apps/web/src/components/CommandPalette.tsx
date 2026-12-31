import { Check, Search, Terminal } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  const { navigate } = useRouter()
  const { copied, copy } = useCopy()

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
  }, [])

  useEffect(() => {
    const openPalette = () => {
      setOpen(true)
      setQuery('')
      setActiveIndex(0)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((current) => {
          if (current) {
            setQuery('')
            setActiveIndex(0)
          }
          return !current
        })
      }
    }

    window.addEventListener('plughub:open-palette', openPalette)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('plughub:open-palette', openPalette)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.cancelAnimationFrame(frame)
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

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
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

  let runningIndex = -1

  return (
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        className="absolute inset-0 h-full w-full cursor-default bg-ink/45 backdrop-blur-[3px]"
        onClick={close}
        aria-label="Close search"
        tabIndex={-1}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search Plughub"
        className="absolute left-1/2 top-[10vh] w-[min(92vw,44rem)] -translate-x-1/2 overflow-hidden rounded-xl border border-rule-strong bg-paper shadow-[0_24px_80px_-20px_rgba(16,19,15,0.45)]"
      >
        <div className="flex items-center gap-3 border-b border-rule px-4">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search docs, registry, commands…"
            className="h-14 w-full border-0 bg-transparent font-sans text-[15px] text-ink outline-none placeholder:text-muted/70"
            aria-label="Search"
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
            className="rounded border border-rule px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted hover:border-ink hover:text-ink"
          >
            esc
          </button>
        </div>

        <div
          id="palette-results"
          role="listbox"
          aria-label="Search results"
          className="max-h-[60vh] overflow-y-auto overscroll-contain p-2"
        >
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="font-display text-lg font-semibold">No matches</p>
              <p className="mt-1 text-[13px] text-muted">
                Try “email”, “troubleshooting”, or “provider”.
              </p>
            </div>
          ) : (
            Object.entries(grouped).map(([group, items]) => (
              <div key={group} role="presentation" className="mb-1">
                <p className="px-3 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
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
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => run(item)}
                      className={cn(
                        'flex w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left transition-colors',
                        active ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/[0.05]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {item.command && (
                          <Terminal
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              active ? 'text-accent' : 'text-muted',
                            )}
                          />
                        )}
                        <span
                          className={cn(
                            'truncate',
                            item.command ? 'font-mono text-[12px]' : 'text-[13.5px]',
                          )}
                        >
                          {item.label}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {item.hint && (
                          <span
                            className={cn(
                              'hidden font-mono text-[10px] uppercase tracking-[0.1em] sm:inline',
                              active ? 'text-paper/50' : 'text-muted',
                            )}
                          >
                            {item.hint}
                          </span>
                        )}
                        {item.command && copied && active && (
                          <Check className="h-3.5 w-3.5 text-accent" />
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-rule bg-paper-2 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
          <span>↑↓ to navigate · ↵ to open</span>
          <span>{results.length} results</span>
        </div>
      </div>
    </div>
  )
}
