import { createElement, type ReactNode } from 'react'
import { CodeBlock } from '../components/CodeBlock'
import { ScrollRegion } from '../components/ui/ScrollRegion'
import { cn } from './cn'
import { Link } from './router'

export interface Heading {
  id: string
  level: number
  text: string
}

type Block =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'quote'; text: string }
  | { kind: 'hr' }

const LIST_RE = /^\s*([-*]|\d+\.)\s+(.+)$/
const HEADING_RE = /^(#{1,6})\s+(.+)$/
const FENCE_RE = /^```(.*)$/
const HR_RE = /^\s*(?:---|\*\*\*|___)\s*$/
const TABLE_SEPARATOR_RE = /^\s*\|?[\s:|-]+\|[\s:|-]*$/

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? ''
  if (!line.trim()) return true
  if (FENCE_RE.test(line.trim())) return true
  if (HEADING_RE.test(line)) return true
  if (HR_RE.test(line)) return true
  if (LIST_RE.test(line)) return true
  if (/^\s*>/.test(line)) return true
  if (line.includes('|') && TABLE_SEPARATOR_RE.test(lines[index + 1] ?? '')) return true
  return false
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

export function parseMarkdown(source: string): { blocks: Block[]; headings: Heading[] } {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  const headings: Heading[] = []
  const seen = new Map<string, number>()
  let index = 0

  const nextId = (text: string): string => {
    const base = slugify(text) || 'section'
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}-${count}`
  }

  while (index < lines.length) {
    const line = lines[index] ?? ''

    if (!line.trim()) {
      index += 1
      continue
    }

    const fence = FENCE_RE.exec(line.trim())
    if (fence) {
      const lang = (fence[1] ?? '').trim()
      const code: string[] = []
      index += 1
      while (index < lines.length && !(lines[index] ?? '').trim().startsWith('```')) {
        code.push(lines[index] ?? '')
        index += 1
      }
      index += 1
      blocks.push({ kind: 'code', lang, code: code.join('\n') })
      continue
    }

    const heading = HEADING_RE.exec(line)
    if (heading) {
      const level = (heading[1] ?? '#').length
      const rawText = (heading[2] ?? '').trim()
      const text = rawText
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      const id = nextId(text)
      blocks.push({ kind: 'heading', level, text: rawText, id })
      headings.push({ id, level, text })
      index += 1
      continue
    }

    if (HR_RE.test(line)) {
      blocks.push({ kind: 'hr' })
      index += 1
      continue
    }

    if (line.includes('|') && TABLE_SEPARATOR_RE.test(lines[index + 1] ?? '')) {
      const head = splitTableRow(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length) {
        const row = lines[index] ?? ''
        if (!row.trim() || !row.includes('|')) break
        if (TABLE_SEPARATOR_RE.test(row)) {
          index += 1
          continue
        }
        rows.push(splitTableRow(row))
        index += 1
      }
      blocks.push({ kind: 'table', head, rows })
      continue
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^\s*>/.test(lines[index] ?? '')) {
        quote.push((lines[index] ?? '').replace(/^\s*>\s?/, ''))
        index += 1
      }
      blocks.push({ kind: 'quote', text: quote.join(' ') })
      continue
    }

    const listMatch = LIST_RE.exec(line)
    if (listMatch) {
      const ordered = /^\d+\.$/.test(listMatch[1] ?? '')
      const items: string[] = []
      while (index < lines.length) {
        const candidate = lines[index] ?? ''
        const match = LIST_RE.exec(candidate)
        if (match) {
          if (/^\d+\.$/.test(match[1] ?? '') !== ordered) break
          items.push((match[2] ?? '').trim())
          index += 1
          continue
        }
        const continuation = /^\s{2,}\S/.test(candidate) && candidate.trim()
        if (continuation && items.length > 0) {
          items[items.length - 1] = `${items[items.length - 1]} ${candidate.trim()}`
          index += 1
          continue
        }
        break
      }
      blocks.push({ kind: 'list', ordered, items })
      continue
    }

    const paragraph: string[] = []
    while (index < lines.length && !isBlockStart(lines, index)) {
      paragraph.push((lines[index] ?? '').trim())
      index += 1
    }
    if (paragraph.length === 0) {
      paragraph.push(line.trim())
      index += 1
    }
    blocks.push({ kind: 'paragraph', text: paragraph.join(' ') })
  }

  return { blocks, headings }
}

export function extractHeadings(source: string): Heading[] {
  return parseMarkdown(source).headings.filter((heading) => heading.level >= 2)
}

function renderLink(href: string, label: string, key: string): ReactNode {
  const isInternal = href.startsWith('/') && !href.startsWith('//')
  const isAnchor = href.startsWith('#')

  if (isInternal) {
    return (
      <Link key={key} to={href} className="doc-link">
        {label}
      </Link>
    )
  }

  if (isAnchor) {
    return (
      <a key={key} href={href} className="doc-link">
        {label}
      </a>
    )
  }

  return (
    <a key={key} href={href} className="doc-link" target="_blank" rel="noreferrer">
      {label}
      <span aria-hidden="true"> ↗</span>
    </a>
  )
}

export function renderInline(text: string, keyPrefix = 'i'): ReactNode[] {
  const nodes: ReactNode[] = []
  // Local to each call so nested rendering (e.g. inline code inside bold)
  // cannot share or corrupt `lastIndex`.
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/
  let lastIndex = 0
  let count = 0

  while (true) {
    const match = pattern.exec(text.slice(lastIndex))
    if (!match) break
    const start = lastIndex + match.index
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start))
    }

    const token = match[0]
    const key = `${keyPrefix}-${count}`
    count += 1

    if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), `${key}-b`)}</strong>)
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="doc-inline-code">
          {token.slice(1, -1)}
        </code>,
      )
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (link) nodes.push(renderLink(link[2] ?? '#', link[1] ?? '', key))
      else nodes.push(token)
    }

    lastIndex = start + token.length
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

function withKeys<T>(values: T[], getKey: (value: T) => string): { key: string; value: T }[] {
  const counts = new Map<string, number>()
  return values.map((value) => {
    const base = getKey(value)
    const occurrence = counts.get(base) ?? 0
    counts.set(base, occurrence + 1)
    return { key: `${base}-${occurrence}`, value }
  })
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.kind) {
    case 'heading': {
      if (block.level === 1) {
        return (
          <h1 key={index} id={block.id} className="doc-h1">
            {renderInline(block.text, `h${index}`)}
          </h1>
        )
      }
      const sectionTitle = block.text.replace(/[`*]/g, '')
      return createElement(
        `h${block.level}`,
        { key: index, id: block.id, className: 'doc-heading' },
        renderInline(block.text, `h${index}`),
        <a
          key="anchor"
          className="doc-anchor"
          href={`#${block.id}`}
          aria-label={`Link to section: ${sectionTitle}`}
        >
          #
        </a>,
      )
    }
    case 'paragraph':
      return <p key={index}>{renderInline(block.text, `p${index}`)}</p>
    case 'code':
      return (
        <CodeBlock
          key={index}
          code={block.code}
          lang={block.lang || undefined}
          variant="doc"
          regionLabel={`${block.lang || 'text'} code sample ${index + 1}`}
        />
      )
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul'
      return (
        <Tag key={index}>
          {withKeys(block.items, (item) => item).map(({ key, value }) => (
            <li key={key}>{renderInline(value, `l${index}-${key}`)}</li>
          ))}
        </Tag>
      )
    }
    case 'table':
      return (
        <ScrollRegion
          key={index}
          label={`Table ${index + 1}: ${block.head.join(', ')}`}
          className="doc-table-wrap"
        >
          <table className="doc-table">
            <thead>
              <tr>
                {withKeys(block.head, (cell) => cell).map(({ key, value }) => (
                  <th key={key}>{renderInline(value, `th${index}-${key}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {withKeys(block.rows, (row) => row.join('|')).map(({ key: rowKey, value: row }) => (
                <tr key={rowKey}>
                  {withKeys(row, (cell) => cell).map(({ key: cellKey, value: cell }) => (
                    <td key={cellKey}>{renderInline(cell, `td${index}-${rowKey}-${cellKey}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )
    case 'quote':
      return (
        <blockquote key={index}>
          <p>{renderInline(block.text, `q${index}`)}</p>
        </blockquote>
      )
    case 'hr':
      return <hr key={index} />
    default:
      return null
  }
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const { blocks } = parseMarkdown(source)
  return <div className={cn('prose-doc', className)}>{blocks.map(renderBlock)}</div>
}
