import { ChevronRight, List } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { DOC_GROUPS, docs, type DocEntry } from '../lib/docs'
import type { Heading } from '../lib/markdown'
import { Link } from '../lib/router'

function DocToc({ headings }: { headings: Heading[] }) {
  const [activeId, setActiveId] = useState(headings[0]?.id ?? '')
  const key = headings.map((heading) => heading.id).join('|')

  useEffect(() => {
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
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
    // `key` captures the heading set without depending on a fresh array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (headings.length === 0) return null

  return (
    <nav aria-label="On this page" className="text-[12.5px]">
      <p className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        <List className="h-3 w-3" /> On this page
      </p>
      <ul className="space-y-0.5 border-l border-rule">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={cn(
                '-ml-px block border-l py-1 leading-snug transition-colors',
                heading.level === 2 ? 'pl-3' : 'pl-6 text-[12px]',
                activeId === heading.id
                  ? 'border-ink font-medium text-ink'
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
    <nav aria-label="Documentation" className="text-[13.5px]">
      <Link
        to="/docs"
        className={cn(
          'mb-6 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors',
          activeSlug ? 'text-muted hover:text-ink' : 'text-ink',
        )}
      >
        Documentation
      </Link>
      {DOC_GROUPS.map((group) => (
        <div key={group} className="mb-6">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">{group}</p>
          <ul className="space-y-0.5">
            {docs
              .filter((doc) => doc.group === group)
              .map((doc) => (
                <li key={doc.slug}>
                  <Link
                    to={`/docs/${doc.slug}`}
                    className={cn(
                      '-ml-px block border-l py-1.5 pl-3 transition-colors',
                      activeSlug === doc.slug
                        ? 'border-ink font-medium text-ink'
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

      <div className="mt-8 border-t border-rule pt-4">
        <a
          href="https://github.com/tobechi-dev/plughub_/blob/main/CONTRIBUTING.md"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between gap-2 text-[12.5px] text-muted transition-colors hover:text-ink"
        >
          Contributing guide <ChevronRight className="h-3.5 w-3.5" />
        </a>
        <a
          href="https://github.com/tobechi-dev/plughub_/discussions"
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex items-center justify-between gap-2 text-[12.5px] text-muted transition-colors hover:text-ink"
        >
          Ask in Discussions <ChevronRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </nav>
  )
}

function MobileDocsNav({ activeSlug, doc }: { activeSlug?: string; doc?: DocEntry }) {
  return (
    <div className="mb-8 lg:hidden">
      <details className="group rounded-lg border border-rule bg-paper-2">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[13.5px] font-medium">
          {doc ? doc.title : 'Browse documentation'}
          <ChevronRight className="h-4 w-4 text-muted transition-transform group-open:rotate-90" />
        </summary>
        <div className="border-t border-rule px-4 py-3">
          {DOC_GROUPS.map((group) => (
            <div key={group} className="mb-4 last:mb-0">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {group}
              </p>
              {docs
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <Link
                    key={entry.slug}
                    to={`/docs/${entry.slug}`}
                    className={cn(
                      'block py-1.5 text-[13.5px]',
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
        'page-shell grid gap-10 py-10 md:py-14 lg:grid-cols-[210px_minmax(0,1fr)]',
        hasToc && 'xl:grid-cols-[210px_minmax(0,1fr)_190px]',
      )}
    >
      <aside className="hidden lg:block">
        <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">
          <DocSidebar activeSlug={activeSlug} />
        </div>
      </aside>

      <div className="min-w-0">
        <MobileDocsNav activeSlug={activeSlug} doc={doc} />
        {headings.length > 0 && (
          <details className="mb-8 rounded-lg border border-rule bg-paper-2 xl:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              On this page
              <ChevronRight className="h-3.5 w-3.5 transition-transform [details[open]_&]:rotate-90" />
            </summary>
            <div className="border-t border-rule px-4 py-3">
              <DocToc headings={headings} />
            </div>
          </details>
        )}
        {children}
      </div>

      {hasToc && (
        <aside className="hidden xl:block">
          <div className="sticky top-24">
            <DocToc headings={headings} />
          </div>
        </aside>
      )}
    </div>
  )
}
