import { ArrowRight, ArrowUpRight, Search } from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
import { buttonClass } from '../components/ui/Button'
import { usePageMeta } from '../lib/meta'
import { Link } from '../lib/router'

const LINKS = [
  {
    label: 'Documentation',
    to: '/docs',
    description: 'Package-first guides, optional Backkit glue, and migration',
  },
  {
    label: 'Quickstart',
    to: '/docs/quickstart',
    description: 'Install the email packages or opt into optional HTTP',
  },
  {
    label: 'Email migration guide',
    to: '/docs/email-packages-migration',
    description: 'Move legacy copied-source email projects to packages',
  },
  { label: 'Registry', to: '/registry', description: 'Capabilities, providers, and packages' },
  {
    label: 'Troubleshooting',
    to: '/docs/troubleshooting',
    description: 'Known problems and fixes',
  },
]

export function NotFound() {
  usePageMeta('Page not found')

  return (
    <div className="page-shell py-14 md:py-20">
      <div className="max-w-3xl">
        <p className="font-mono text-sm text-muted">404</p>
        <h1 className="display-1 mt-4">That page is not in the registry.</h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
          The URL may be old, mistyped, or pointing at documentation that moved. The pages below are
          all generated from the current repository.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            data-palette-trigger
            onClick={() => window.dispatchEvent(new CustomEvent('plughub:open-palette'))}
            className={buttonClass({ variant: 'primary' })}
          >
            <Search className="h-4 w-4" aria-hidden="true" /> Search the site
            <kbd className="ml-1 rounded-[3px] border border-white/25 px-1.5 py-0.5 font-mono text-xs text-code-muted">
              ⌘K
            </kbd>
          </button>
          <Link to="/" className={buttonClass({ variant: 'secondary' })}>
            Back home <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <nav aria-label="Suggested pages" className="mt-12 max-w-3xl border-t border-rule">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="group flex items-center justify-between gap-4 border-b border-rule py-4"
          >
            <span className="min-w-0">
              <span className="block font-medium text-ink transition-colors group-hover:text-signal-deep">
                {link.label}
              </span>
              <span className="mt-0.5 block text-sm text-muted">{link.description}</span>
            </span>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-ink"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>

      <p className="mt-10 font-mono text-xs text-muted">Or start with packages</p>
      <div className="sheet mt-2 grid max-w-3xl overflow-hidden rounded-[6px] sm:grid-cols-2">
        <div className="min-w-0 p-5">
          <p className="font-mono text-xs text-muted">Packages · primary</p>
          <CopyCommand
            command="npm install @plughub_/email @plughub_/provider-email-resend"
            tone="light"
            size="sm"
            className="mt-1.5"
          />
        </div>
        <div className="min-w-0 border-t border-rule p-5 sm:border-l sm:border-t-0">
          <p className="font-mono text-xs text-muted">Optional Backkit glue</p>
          <CopyCommand
            command="npx @plughub_/backkit add email --provider resend"
            tone="light"
            size="sm"
            className="mt-1.5"
          />
        </div>
      </div>
    </div>
  )
}
