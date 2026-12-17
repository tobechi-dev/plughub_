import { ArrowUpRight, Menu, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '../lib/cn'
import { GITHUB_URL, NPM_URL } from '../lib/meta'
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger to close the mobile menu
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const openPalette = () => {
    window.dispatchEvent(new CustomEvent('plughub:open-palette'))
  }

  return (
    <>
      <div className="relative z-40 border-b border-white/10 bg-ink text-white">
        <div className="page-shell flex h-9 items-center justify-between gap-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/55">
          <a
            href={NPM_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 transition-colors hover:text-accent"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            backkit 0.1.1 is on npm
            <ArrowUpRight className="h-3 w-3" />
          </a>
          <div className="hidden items-center gap-4 sm:flex">
            <span>Apache-2.0</span>
            <span aria-hidden="true" className="text-white/20">
              /
            </span>
            <span>Contracts are experimental</span>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-rule bg-paper/92 backdrop-blur-md">
        <div className="page-shell flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 text-ink" aria-label="Plughub home">
            <BrandMark />
            <span className="font-display text-[22px] font-bold leading-none tracking-[-0.03em]">
              plughub
            </span>
            <span className="ml-1 hidden rounded border border-rule px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted sm:inline">
              registry
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors',
                  isActive(pathname, item.to)
                    ? 'bg-ink/[0.06] text-ink'
                    : 'text-muted hover:bg-ink/[0.04] hover:text-ink',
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
              className="hidden items-center gap-2 rounded-md border border-rule bg-paper-2 py-2 pl-2.5 pr-2 text-muted transition-colors hover:border-rule-strong hover:text-ink sm:flex"
              aria-label="Search documentation"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="text-[12.5px]">Search</span>
              <kbd className="ml-2 rounded border border-rule bg-paper px-1.5 py-0.5 font-mono text-[10px] text-muted">
                ⌘K
              </kbd>
            </button>

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-md border border-rule px-3 py-2 text-[13px] font-medium text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper sm:flex"
            >
              <GitHubMark className="h-3.5 w-3.5" />
              GitHub
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-rule text-ink md:hidden"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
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
                  className={cn(
                    'flex min-h-11 items-center border-b border-rule/70 py-3 text-[15px] font-medium last:border-0',
                    isActive(pathname, item.to) ? 'text-ink' : 'text-muted',
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={openPalette}
                className="flex min-h-11 items-center gap-2 border-b border-rule/70 py-3 text-left text-[15px] font-medium text-muted"
              >
                <Search className="h-4 w-4" /> Search documentation
              </button>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center gap-2 py-3 text-[15px] font-medium text-muted"
              >
                <GitHubMark className="h-4 w-4" /> GitHub
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </nav>
          </div>
        )}
      </header>
    </>
  )
}
