import { ArrowUpRight, Menu, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { GITHUB_URL } from '../lib/meta'
import { Link, usePathname } from '../lib/router'
import { BrandMark } from './BrandMark'
import { GitHubMark } from './GitHubMark'

const NAV = [
  { label: 'Docs', to: '/docs' },
  { label: 'Registry', to: '/registry' },
  { label: 'Community', to: '/docs/community' },
]

function isActive(pathname: string, to: string): boolean {
  if (to === '/docs') return pathname === '/docs' || pathname.startsWith('/docs/')
  return pathname === to
}

export function SiteHeader() {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger to close the mobile menu
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMobileOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [mobileOpen])

  const openPalette = () => {
    setMobileOpen(false)
    window.dispatchEvent(new CustomEvent('plughub:open-palette'))
  }

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur-md"
    >
      <div className="page-shell flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 text-ink" aria-label="Plughub home">
          <BrandMark />
          <span className="brand-word">plughub</span>
        </Link>

        <nav className="hidden h-16 items-stretch md:flex" aria-label="Primary">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isActive(pathname, item.to) ? 'page' : undefined}
              className={cn(
                'inline-flex h-16 items-center border-b-2 px-3.5 text-sm font-medium transition-colors',
                isActive(pathname, item.to)
                  ? 'border-signal text-ink'
                  : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openPalette}
            data-palette-trigger
            className="hidden min-h-10 items-center gap-2 rounded-[4px] border border-rule-strong/70 bg-paper-2 px-3 text-sm text-ink transition-colors hover:border-ink sm:inline-flex"
          >
            <Search className="h-4 w-4 text-muted" aria-hidden="true" />
            <span>Search</span>
            <kbd className="ml-1 rounded-[3px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-xs text-muted">
              ⌘K
            </kbd>
          </button>

          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden min-h-10 items-center gap-2 rounded-[4px] border border-rule-strong/70 px-3 text-sm font-medium text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper sm:inline-flex"
          >
            <GitHubMark className="h-4 w-4" />
            GitHub
          </a>

          <button
            ref={menuButtonRef}
            type="button"
            data-mobile-menu-trigger
            onClick={() => setMobileOpen((open) => !open)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[4px] border border-rule-strong/70 text-ink transition-colors hover:border-ink md:hidden"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-nav" className="border-t border-rule bg-paper md:hidden">
          <nav className="page-shell flex flex-col py-2" aria-label="Mobile">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive(pathname, item.to) ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 items-center justify-between border-b border-rule/70 text-base last:border-0',
                  isActive(pathname, item.to) ? 'font-semibold text-ink' : 'text-muted',
                )}
              >
                {item.label}
                {isActive(pathname, item.to) && (
                  <span className="h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
                )}
              </Link>
            ))}
            <button
              type="button"
              onClick={openPalette}
              data-palette-trigger
              className="flex min-h-12 items-center gap-2 border-b border-rule/70 text-left text-base text-muted"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Search docs, registry, and commands
            </button>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center gap-2 text-base text-muted"
            >
              <GitHubMark className="h-4 w-4" /> GitHub
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      )}
    </header>
  )
}
