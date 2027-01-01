import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Pencil, X } from 'lucide-react'
import { useMemo } from 'react'
import { DocsLayout } from '../components/DocsLayout'
import { editUrl, getDoc, getDocNeighbors, rawUrl, readingTime } from '../lib/docs'
import { extractHeadings, Markdown } from '../lib/markdown'
import { usePageMeta } from '../lib/meta'
import { Link } from '../lib/router'
import { copyAnnouncement, useCopy } from '../lib/useCopy'
import { NotFound } from './NotFound'

export function DocPage({ slug }: { slug: string }) {
  const doc = getDoc(slug)
  const { copied, failed, copy } = useCopy()

  const body = useMemo(() => (doc ? doc.content.replace(/^#\s+.+\n+/, '') : ''), [doc])
  const headings = useMemo(() => extractHeadings(body), [body])

  usePageMeta(doc?.title ?? 'Page not found', doc?.description)

  if (!doc) return <NotFound />

  const { previous, next } = getDocNeighbors(doc.slug)
  const minutes = readingTime(doc.content)
  const copyStatus = copyAnnouncement(copied, failed, 'Markdown')

  return (
    <DocsLayout activeSlug={doc.slug} doc={doc} headings={headings}>
      <div className="max-w-3xl">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-sm text-muted"
        >
          <Link
            to="/docs"
            className="inline-flex min-h-9 items-center transition-colors hover:text-ink"
          >
            Docs
          </Link>
          <span aria-hidden="true">/</span>
          <span>{doc.group}</span>
          <span aria-hidden="true">/</span>
          <span className="text-ink">{doc.title}</span>
        </nav>

        <header className="mt-4 border-b border-rule pb-8">
          <h1 className="display-2 max-w-3xl">{doc.title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">{doc.description}</p>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <p className="font-mono text-xs text-muted">
              {minutes} min read · Plain Markdown · v0.1
            </p>

            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={() => void copy(doc.content)}
                className={
                  copied || failed
                    ? 'inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-signal-deep bg-paper-2 px-3 text-sm font-medium text-signal-deep transition-colors'
                    : 'inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-rule-strong/70 bg-paper-2 px-3 text-sm font-medium text-ink transition-colors hover:border-ink'
                }
              >
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : failed ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copied ? 'Copied' : failed ? 'Copy failed' : 'Copy Markdown'}
              </button>
              <span role="status" aria-live="polite" className="sr-only">
                {copyStatus}
              </span>
              <a
                href={editUrl(doc.githubPath)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-rule px-3 text-sm text-muted transition-colors hover:border-ink hover:text-ink"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
              </a>
              <a
                href={rawUrl(doc.githubPath)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border border-rule px-3 text-sm text-muted transition-colors hover:border-ink hover:text-ink"
                aria-label="View raw Markdown on GitHub"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" /> Raw
              </a>
            </div>
          </div>
        </header>

        <article className="mt-8">
          <Markdown source={body} />
        </article>

        <footer className="mt-12 border-t border-rule pt-6">
          <p className="text-sm leading-relaxed text-muted">
            Found something wrong? Use <strong className="font-medium text-ink">Edit</strong> above
            to open a pull request, or ask in{' '}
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

          <nav aria-label="Documentation pages" className="mt-8 grid gap-4 sm:grid-cols-2">
            {previous ? (
              <Link
                to={`/docs/${previous.slug}`}
                className="group flex flex-col justify-center rounded-[6px] border border-rule bg-paper-2 p-4 transition-colors hover:border-ink"
              >
                <span className="flex items-center gap-1.5 font-mono text-xs text-muted">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Previous
                </span>
                <span className="mt-1 font-display text-lg font-semibold tracking-[-0.01em]">
                  {previous.title}
                </span>
              </Link>
            ) : (
              <span className="hidden sm:block" aria-hidden="true" />
            )}
            {next && (
              <Link
                to={`/docs/${next.slug}`}
                className="group flex flex-col justify-center rounded-[6px] border border-rule bg-paper-2 p-4 text-right transition-colors hover:border-ink sm:col-start-2"
              >
                <span className="flex items-center justify-end gap-1.5 font-mono text-xs text-muted">
                  Next <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="mt-1 font-display text-lg font-semibold tracking-[-0.01em]">
                  {next.title}
                </span>
              </Link>
            )}
          </nav>
        </footer>
      </div>
    </DocsLayout>
  )
}
