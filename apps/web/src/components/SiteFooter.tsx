import { ArrowUp, ArrowUpRight } from 'lucide-react'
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
  const year = new Date().getFullYear()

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
          <p className="mt-5 text-sm text-muted">Apache-2.0 license · Open source</p>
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

      <div className="border-t border-rule bg-paper-2">
        <div className="page-shell">
          <div className="grid md:grid-cols-[minmax(0,1fr)_15.5rem_12.5rem]">
            <div className="flex items-center gap-3.5 py-6 md:min-h-[6.75rem] md:py-7 md:pr-8">
              <span className="hidden h-2.5 w-2.5 shrink-0 bg-signal sm:block" aria-hidden="true" />
              <p className="font-display text-[clamp(1.3rem,2.2vw,1.95rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ink [font-stretch:106%]">
                Packages first. Optional glue. Open contracts.
              </p>
            </div>

            <div className="flex flex-col justify-center gap-1.5 border-t border-rule py-5 md:border-l md:border-t-0 md:px-7 md:py-6">
              <a
                href={`${GITHUB_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-sm text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
              >
                Apache-2.0 license
              </a>
              <p className="font-mono text-xs leading-5 text-muted">
                © {year} Plughub contributors
              </p>
            </div>

            <div className="border-t border-rule md:border-l md:border-t-0">
              <a
                href="#top"
                className="group flex h-full min-h-14 items-center justify-between gap-3 py-4 font-mono text-xs text-ink transition-colors hover:bg-signal md:min-h-[6.75rem] md:px-6"
              >
                <span>Back to top</span>
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-rule-strong bg-paper transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-paper">
                  <ArrowUp
                    className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
