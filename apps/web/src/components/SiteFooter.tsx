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
      {
        label: '@plughub_/email on npm',
        href: 'https://www.npmjs.com/package/@plughub_/email',
        internal: false,
      },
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
      <div className="page-shell grid gap-10 py-12 md:grid-cols-[1.2fr_2fr] md:py-14">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="Plughub home">
            <BrandMark />
            <span className="brand-word">plughub</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            A package-first, open-source registry of backend capabilities for Node. Install the
            runtime and provider packages, or generate optional project glue with backkit.
          </p>
          <p className="mt-5 text-sm text-muted">
            Apache-2.0 license · Maintained by Tobechukwu Ejiofor
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className="font-mono text-xs font-medium text-muted">{column.title}</h2>
              <ul className="mt-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.internal ? (
                      <Link
                        to={link.href}
                        className="inline-flex min-h-10 items-center text-sm text-ink/85 transition-colors hover:text-ink"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-10 items-center gap-1 text-sm text-ink/85 transition-colors hover:text-ink"
                      >
                        {link.label}
                        <ArrowUpRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-rule">
        <div className="page-shell flex flex-col gap-2 py-5 font-mono text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Tobechukwu Ejiofor. Released under Apache-2.0.</p>
          <p>Packages first. Optional glue. Open contracts.</p>
        </div>
      </div>
    </footer>
  )
}
