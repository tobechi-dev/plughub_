import { ArrowRight, Search } from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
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
    <div className="page-shell py-16 md:py-24">
      <p className="eyebrow">
        <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" /> 404
      </p>
      <h1 className="mt-4 max-w-2xl font-display text-5xl font-bold leading-[0.95] tracking-[-0.045em] md:text-7xl">
        That page is not in the registry.
      </h1>
      <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-muted">
        The URL may be old, mistyped, or pointing at documentation that moved. The pages below are
        all generated from the current repository.
      </p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('plughub:open-palette'))}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3 text-[13.5px] font-semibold text-paper transition-colors hover:bg-ink/85"
        >
          <Search className="h-4 w-4" /> Search the site
          <kbd className="ml-2 rounded border border-white/20 px-1.5 py-0.5 font-mono text-[10px] text-paper/60">
            ⌘K
          </kbd>
        </button>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-rule px-5 py-3 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink"
        >
          Back home <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
        {LINKS.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="group bg-paper px-5 py-5 transition-colors hover:bg-paper-2"
          >
            <span className="font-display text-lg font-semibold">{link.label}</span>
            <span className="mt-1 block text-[12.5px] text-muted">{link.description}</span>
          </Link>
        ))}
      </div>

      <div className="mt-12 max-w-md space-y-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          Or start with packages
        </p>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            Packages · primary
          </p>
          <CopyCommand
            command="npm install @plughub_/email @plughub_/provider-email-resend"
            className="mt-1.5"
          />
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            Optional Backkit glue
          </p>
          <CopyCommand
            command="npx @plughub_/backkit add email --provider resend"
            className="mt-1.5"
          />
        </div>
      </div>
    </div>
  )
}
