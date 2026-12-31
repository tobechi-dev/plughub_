import { ChevronRight } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { cn } from '../lib/cn'
import { DOC_GROUPS, type DocEntry, docs } from '../lib/docs'
import type { Heading } from '../lib/markdown'
import { Link } from '../lib/router'

const CONTRIBUTING_URL = 'https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md'
const DISCUSSIONS_URL = 'https://github.com/tobechi-dev/plughub_/discussions'

function DocToc({ headings, showLabel = true }: { headings: Heading[]; showLabel?: boolean }) {
  const [activeId, setActiveId] = useState(headings[0]?.id ?? '')
  // Serialize heading IDs so the effect re-runs only when the heading set changes.
  const headingKey = headings.map((heading) => heading.id).join('|')

  useEffect(() => {
    const elements = (headingKey ? headingKey.split('|') : [])
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null)

    if (elements.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting)
        if (visible) setActiveId(visible.target.id)
      },
      { rootMargin: '-110px 0px -65% 0px', threshold: 0 },
    )

    for (const element of elements) observer.observe(element)
    return () => observer.disconnect()
  }, [headingKey])

  if (headings.length === 0) return null

  return (
    <nav aria-label="On this page" className="text-sm">
      {showLabel && <p className="mb-2 font-mono text-xs text-muted">On this page</p>}
      <ul className="border-l border-rule">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={cn(
                '-ml-px flex min-h-9 items-center border-l py-1.5 pr-1 leading-snug transition-colors',
                heading.level === 2 ? 'pl-3' : 'pl-6 text-[13px]',
                activeId === heading.id
                  ? 'border-signal font-medium text-ink'
                  : 'border-transparent text-muted hover:border-rule-strong hover:text-ink',
              )}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function DocSidebar({ activeSlug }: { activeSlug?: string }) {
  return (
    <nav aria-label="Documentation" className="text-sm">
      <Link
        to="/docs"
        className={cn(
          'mb-5 inline-flex min-h-10 items-center font-mono text-xs transition-colors',
          activeSlug ? 'text-muted hover:text-ink' : 'text-ink',
        )}
      >
        Documentation
      </Link>
      {DOC_GROUPS.map((group) => (
        <div key={group} className="mb-6">
          <p className="mb-1 font-mono text-xs text-muted">{group}</p>
          <ul>
            {docs
              .filter((doc) => doc.group === group)
              .map((doc) => (
                <li key={doc.slug}>
                  <Link
                    to={`/docs/${doc.slug}`}
                    className={cn(
                      '-ml-px flex min-h-10 items-center border-l py-2 pl-3 transition-colors',
                      activeSlug === doc.slug
                        ? 'border-signal font-medium text-ink'
                        : 'border-transparent text-muted hover:border-rule-strong hover:text-ink',
                    )}
                  >
                    {doc.title}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}

      <div className="mt-8 border-t border-rule pt-2">
        <a
          href={CONTRIBUTING_URL}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-10 items-center justify-between gap-2 text-sm text-muted transition-colors hover:text-ink"
        >
          Contributing guide <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </a>
        <a
          href={DISCUSSIONS_URL}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-10 items-center justify-between gap-2 text-sm text-muted transition-colors hover:text-ink"
        >
          Ask in Discussions <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </nav>
  )
}

function MobileDocsNav({ activeSlug, doc }: { activeSlug?: string; doc?: DocEntry }) {
  return (
    <div className="mb-8 lg:hidden">
      <details className="group sheet rounded-[6px]">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
          {doc ? doc.title : 'Browse documentation'}
          <ChevronRight
            className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-rule px-4 py-3">
          {DOC_GROUPS.map((group) => (
            <div key={group} className="mb-4 last:mb-0">
              <p className="mb-1 font-mono text-xs text-muted">{group}</p>
              {docs
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <Link
                    key={entry.slug}
                    to={`/docs/${entry.slug}`}
                    className={cn(
                      'flex min-h-10 items-center text-sm',
                      activeSlug === entry.slug ? 'font-medium text-ink' : 'text-muted',
                    )}
                  >
                    {entry.title}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}

export function DocsLayout({
  activeSlug,
  doc,
  headings,
  children,
}: {
  activeSlug?: string
  doc?: DocEntry
  headings: Heading[]
  children: ReactNode
}) {
  const hasToc = headings.length > 0

  return (
    <div
      className={cn(
        'page-shell grid gap-10 py-10 md:py-12 lg:grid-cols-[220px_minmax(0,1fr)]',
        hasToc && 'xl:grid-cols-[220px_minmax(0,1fr)_200px]',
      )}
    >
      <aside aria-label="Documentation navigation" className="hidden lg:block">
        <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
          <DocSidebar activeSlug={activeSlug} />
        </div>
      </aside>

      <div className="min-w-0">
        <MobileDocsNav activeSlug={activeSlug} doc={doc} />
        {hasToc && (
          <details className="group sheet mb-8 rounded-[6px] xl:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 py-2.5 text-sm font-medium">
              On this page
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90"
                aria-hidden="true"
              />
            </summary>
            <div className="border-t border-rule px-4 py-3">
              <DocToc headings={headings} showLabel={false} />
            </div>
          </details>
        )}
        {children}
      </div>

      {hasToc && (
        <aside aria-label="On this page" className="hidden xl:block">
          <div className="sticky top-24">
            <DocToc headings={headings} />
          </div>
        </aside>
      )}
    </div>
  )
}
