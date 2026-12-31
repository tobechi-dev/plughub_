import {
  ArrowRight,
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

function DocCard({ doc, index }: { doc: DocEntry; index: number }) {
  const Icon = ICONS[doc.slug] ?? Compass
  return (
    <Link
      to={`/docs/${doc.slug}`}
      className="group flex flex-col rounded-xl border border-rule bg-paper p-5 transition-colors hover:border-rule-strong hover:bg-paper-2"
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {String(index + 1).padStart(2, '0')}
        </span>
        <Icon className="h-4 w-4 text-muted" />
      </div>
      <h3 className="mt-5 font-display text-xl font-semibold tracking-[-0.02em]">{doc.title}</h3>
      <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted">{doc.description}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
        Read
        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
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
      <div className="max-w-3xl">
        <p className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
          Documentation
        </p>
        <h1 className="mt-4 font-display text-4xl font-bold leading-[0.98] tracking-[-0.04em] md:text-6xl">
          Run it without guessing.
        </h1>
        <p className="mt-5 max-w-2xl text-[15.5px] leading-relaxed text-muted md:text-base">
          Plughub is package-first: the canonical runtime and provider packages are the primary way
          to consume capabilities, and the optional backkit CLI generates thin project glue when you
          want files checked in. These pages explain the packages, the optional Hono adapter,
          Backkit behavior, legacy migration, and where the edges are. They are written from the
          same Markdown that lives in <code className="inline-code">docs/</code> on GitHub.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="rounded-full border border-rule bg-paper-2 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Package-first runtime
          </span>
          <span className="rounded-full border border-rule bg-paper-2 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Optional Backkit glue
          </span>
          <span className="rounded-full border border-rule bg-paper-2 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            SEC-02 open
          </span>
        </div>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {start.map((doc, index) => (
          <DocCard key={doc.slug} doc={doc} index={index} />
        ))}
      </div>

      <div className="mt-14">
        <div className="flex items-end justify-between gap-4 border-b border-rule pb-3">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">Reference</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            {reference.length} pages
          </span>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {reference.map((doc, index) => (
            <DocCard key={doc.slug} doc={doc} index={index + start.length} />
          ))}
        </div>
      </div>

      <div className="mt-14">
        <div className="flex items-end justify-between gap-4 border-b border-rule pb-3">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            When something breaks
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            {help.length} pages
          </span>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {help.map((doc, index) => (
            <DocCard key={doc.slug} doc={doc} index={index + start.length + reference.length} />
          ))}
        </div>
      </div>

      <div className="mt-14 grid gap-5 rounded-xl border border-ink bg-ink p-6 text-paper md:grid-cols-[1fr_auto] md:items-center md:p-8">
        <div>
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
            <Terminal className="h-3.5 w-3.5" /> For coding agents
          </p>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em]">
            Give an agent the map, not a scraped page.
          </h2>
          <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-paper/60">
            <code className="font-mono text-paper/85">/llms.txt</code> lists every doc with
            package-first guidance, optional Backkit behavior, SEC-02 caveats, and canonical URLs.
            Open any page and use{' '}
            <strong className="font-semibold text-paper/90">Copy Markdown</strong> to paste the
            exact source into a prompt or an editor.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
          <a
            href="/llms.txt"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:bg-paper"
          >
            Open llms.txt <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={`${GITHUB_URL}/tree/main/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-paper transition-colors hover:border-accent hover:text-accent"
          >
            Source on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </DocsLayout>
  )
}
