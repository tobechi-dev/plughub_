import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Pencil } from 'lucide-react'
import { useMemo } from 'react'
import { DocsLayout } from '../components/DocsLayout'
import { editUrl, getDoc, getDocNeighbors, rawUrl, readingTime } from '../lib/docs'
import { extractHeadings, Markdown } from '../lib/markdown'
import { usePageMeta } from '../lib/meta'
import { Link } from '../lib/router'
import { useCopy } from '../lib/useCopy'
import { NotFound } from './NotFound'

export function DocPage({ slug }: { slug: string }) {
  const doc = getDoc(slug)
  const { copied, copy } = useCopy()

  const body = useMemo(() => (doc ? doc.content.replace(/^#\s+.+\n+/, '') : ''), [doc])
  const headings = useMemo(() => extractHeadings(body), [body])

  usePageMeta(doc?.title ?? 'Page not found', doc?.description)

  if (!doc) return <NotFound />

  const { previous, next } = getDocNeighbors(doc.slug)
  const minutes = readingTime(doc.content)

  return (
    <DocsLayout activeSlug={doc.slug} doc={doc} headings={headings}>
      <div className="max-w-3xl">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted"
        >
          <Link to="/docs" className="transition-colors hover:text-ink">
            Docs
          </Link>
          <span aria-hidden="true">/</span>
          <span>{doc.group}</span>
          <span aria-hidden="true">/</span>
          <span className="text-ink">{doc.title}</span>
        </nav>

        <header className="mt-5 border-b border-rule pb-8">
          <h1 className="font-display text-4xl font-bold leading-[1] tracking-[-0.04em] md:text-5xl">
            {doc.title}
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">{doc.description}</p>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted">
              {minutes} min read
            </span>
            <span className="hidden h-3 w-px bg-rule sm:block" aria-hidden="true" />
            <span className="font-mono text-[10px] uppercase tracking-[0.13em] text-muted">
              Plain Markdown · v0.1
            </span>

            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={() => void copy(doc.content)}
                className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper-2 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-ink"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy Markdown'}
              </button>
              <a
                href={editUrl(doc.githubPath)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:border-ink hover:text-ink"
              >
                <Pencil className="h-3 w-3" /> Edit
              </a>
              <a
                href={rawUrl(doc.githubPath)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:border-ink hover:text-ink"
                aria-label="View raw Markdown on GitHub"
              >
                <ExternalLink className="h-3 w-3" /> Raw
              </a>
            </div>
          </div>
        </header>

        <article className="mt-8">
          <Markdown source={body} />
        </article>

        <footer className="mt-12 border-t border-rule pt-6">
          <p className="text-[13px] leading-relaxed text-muted">
            Found something wrong? Use <strong className="font-semibold text-ink">Edit</strong>{' '}
            above to open a pull request, or ask in{' '}
            <a
              href="https://github.com/tobechi-dev/plughub_/discussions"
              target="_blank"
              rel="noreferrer"
              className="doc-link"
            >
              Discussions
            </a>
            .
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {previous ? (
              <Link
                to={`/docs/${previous.slug}`}
                className="group rounded-lg border border-rule bg-paper-2 p-4 transition-colors hover:border-rule-strong"
              >
                <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  <ArrowLeft className="h-3 w-3" /> Previous
                </span>
                <span className="mt-2 block font-display text-lg font-semibold tracking-[-0.01em]">
                  {previous.title}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                to={`/docs/${next.slug}`}
                className="group rounded-lg border border-rule bg-paper-2 p-4 text-right transition-colors hover:border-rule-strong sm:col-start-2"
              >
                <span className="flex items-center justify-end gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  Next <ArrowRight className="h-3 w-3" />
                </span>
                <span className="mt-2 block font-display text-lg font-semibold tracking-[-0.01em]">
                  {next.title}
                </span>
              </Link>
            )}
          </div>
        </footer>
      </div>
    </DocsLayout>
  )
}
