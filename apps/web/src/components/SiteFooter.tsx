import { ArrowUpRight } from 'lucide-react'
import { GITHUB_URL, NPM_URL } from '../lib/meta'
import { Link } from '../lib/router'
import { BrandMark } from './BrandMark'

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Registry', href: '/registry', internal: true },
      { label: 'Documentation', href: '/docs', internal: true },
      { label: 'Quickstart', href: '/docs/quickstart', internal: true },
      { label: 'Concepts', href: '/docs/concepts', internal: true },
      { label: 'Email migration guide', href: '/docs/email-packages-migration', internal: true },
      { label: 'CLI reference', href: '/docs/cli', internal: true },
    ],
  },
  {
    title: 'Project',
    links: [
      { label: 'GitHub', href: GITHUB_URL, internal: false },
      { label: '@plughub_/backkit on npm', href: NPM_URL, internal: false },
      { label: 'Discussions', href: `${GITHUB_URL}/discussions`, internal: false },
      { label: 'Contributing', href: `${GITHUB_URL}/blob/main/CONTRIBUTING.md`, internal: false },
    ],
  },
  {
    title: 'Trust',
    links: [
      { label: 'Apache-2.0 license', href: `${GITHUB_URL}/blob/main/LICENSE`, internal: false },
      { label: 'Security policy', href: `${GITHUB_URL}/blob/main/SECURITY.md`, internal: false },
      {
        label: 'Code of conduct',
        href: `${GITHUB_URL}/blob/main/CODE_OF_CONDUCT.md`,
        internal: false,
      },
      { label: 'Issues', href: `${GITHUB_URL}/issues`, internal: false },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-rule bg-paper">
      <div className="page-shell grid gap-12 py-14 md:grid-cols-[1.4fr_2fr]">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="Plughub home">
            <BrandMark />
            <span className="font-display text-[22px] font-bold tracking-[-0.03em]">plughub</span>
          </Link>
          <p className="mt-4 max-w-xs text-[13.5px] leading-relaxed text-muted">
            A package-first, open-source registry of backend capabilities for Node. Install the
            runtime and provider packages, or generate optional project glue with backkit.
          </p>
          <p className="mt-5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">
            Maintained by Tobechukwu Ejiofor
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">
                {column.title}
              </h2>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.internal ? (
                      <Link
                        to={link.href}
                        className="text-[13.5px] text-ink/80 transition-colors hover:text-ink"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[13.5px] text-ink/80 transition-colors hover:text-ink"
                      >
                        {link.label}
                        <ArrowUpRight className="h-3 w-3 text-muted" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="page-shell flex flex-col gap-3 border-t border-rule py-5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 Tobechukwu Ejiofor. Released under Apache-2.0.</p>
        <p>Packages first. Optional glue. Open contracts.</p>
      </div>

      <div className="pointer-events-none select-none overflow-hidden border-t border-rule/60">
        <div
          aria-hidden="true"
          className="page-shell -mb-[0.22em] pt-6 font-display text-[18vw] font-bold leading-[0.7] tracking-[-0.06em] text-ink/[0.055]"
        >
          plughub
        </div>
      </div>
    </footer>
  )
}
