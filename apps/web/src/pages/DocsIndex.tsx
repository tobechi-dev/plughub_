import {
  ArrowUpRight,
  Boxes,
  Braces,
  Compass,
  ExternalLink,
  HeartHandshake,
  Layers,
  Terminal,
  Wrench,
} from 'lucide-react'
import { DocsLayout } from '../components/DocsLayout'
import { buttonClass } from '../components/ui/Button'
import { type DocEntry, docs } from '../lib/docs'
import { GITHUB_URL, usePageMeta } from '../lib/meta'
import { Link } from '../lib/router'

const ICONS: Record<string, typeof Compass> = {
  introduction: Compass,
  quickstart: Terminal,
  concepts: Layers,
  cli: Braces,
  registry: Boxes,
  'email-packages-migration': Layers,
  troubleshooting: Wrench,
  community: HeartHandshake,
}

function DocRow({ doc }: { doc: DocEntry }) {
  const Icon = ICONS[doc.slug] ?? Compass
  return (
    <Link
      to={`/docs/${doc.slug}`}
      className="group grid gap-2 border-b border-rule py-4 transition-colors sm:grid-cols-[1fr_auto] sm:items-start sm:gap-4"
    >
      <span className="flex items-start gap-3">
        <Icon
          className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-signal-deep"
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="block text-[15px] font-medium text-ink transition-colors group-hover:text-signal-deep">
            {doc.title}
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-muted">{doc.description}</span>
        </span>
      </span>
      <ArrowUpRight
        className="hidden h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-ink sm:block"
        aria-hidden="true"
      />
    </Link>
  )
}

function DocGroupSection({ title, entries }: { title: string; entries: DocEntry[] }) {
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="display-3">{title}</h2>
        <span className="font-mono text-xs text-muted">
          {entries.length} {entries.length === 1 ? 'page' : 'pages'}
        </span>
      </div>
      <div className="mt-3 border-t border-rule">
        {entries.map((doc) => (
          <DocRow key={doc.slug} doc={doc} />
        ))}
      </div>
    </section>
  )
}

export function DocsIndex() {
  usePageMeta(
    'Documentation',
    'Package-first guides, optional Backkit CLI reference, registry metadata, migration, and troubleshooting for Plughub capabilities.',
  )

  const start = docs.filter((doc) => doc.group === 'Start here')
  const reference = docs.filter((doc) => doc.group === 'Reference')
  const help = docs.filter((doc) => doc.group === 'Help')

  return (
    <DocsLayout headings={[]}>
      <div className="max-w-4xl">
        <header className="border-b border-rule pb-8">
          <p className="font-mono text-sm text-muted">Documentation</p>
          <h1 className="display-2 mt-3 max-w-2xl">Run it without guessing.</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
            Plughub is package-first: the canonical runtime and provider packages are the primary
            way to consume capabilities, and the optional backkit CLI generates thin project glue
            when you want files checked in. These pages explain the packages, the optional Hono
            adapter, Backkit behavior, legacy migration, and where the edges are. They are written
            from the same Markdown that lives in <code className="inline-code">docs/</code> on
            GitHub.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {['Package-first runtime', 'Optional Backkit glue', 'SEC-02 open'].map((label) => (
              <span
                key={label}
                className="rounded-[3px] border border-rule bg-paper-2 px-2.5 py-1 font-mono text-xs text-muted"
              >
                {label}
              </span>
            ))}
          </div>
        </header>

        <DocGroupSection title="Start here" entries={start} />
        <DocGroupSection title="Reference" entries={reference} />
        <DocGroupSection title="Help" entries={help} />

        <div className="surface-dark mt-12 grid gap-5 rounded-[6px] border border-white/12 bg-ink p-6 text-code-text md:grid-cols-[1fr_auto] md:items-center md:p-7">
          <div>
            <h2 className="display-3 text-paper">Give an agent the map, not a scraped page.</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-code-muted">
              <code className="font-mono text-code-text">/llms.txt</code> lists every doc with
              package-first guidance, optional Backkit behavior, SEC-02 caveats, and canonical URLs.
              Open any page and use Copy Markdown to paste the exact source into a prompt or an
              editor.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
            <a href="/llms.txt" className={buttonClass({ variant: 'signal' })}>
              Open llms.txt
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href={`${GITHUB_URL}/tree/main/docs`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass({ variant: 'outline-dark' })}
            >
              Source on GitHub
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </DocsLayout>
  )
}
