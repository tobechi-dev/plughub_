import cli from '../../../../docs/cli.md?raw'
import community from '../../../../docs/community.md?raw'
import concepts from '../../../../docs/concepts.md?raw'
import migration from '../../../../docs/email-packages-migration.md?raw'
import quickstart from '../../../../docs/quickstart.md?raw'
import readme from '../../../../docs/README.md?raw'
import registry from '../../../../docs/registry.md?raw'
import troubleshooting from '../../../../docs/troubleshooting.md?raw'

export interface DocEntry {
  slug: string
  title: string
  description: string
  group: DocGroup
  content: string
  githubPath: string
}

export type DocGroup = 'Start here' | 'Reference' | 'Help'

export const DOC_GROUPS: DocGroup[] = ['Start here', 'Reference', 'Help']

export const docs: DocEntry[] = [
  {
    slug: 'introduction',
    title: 'Introduction',
    description:
      'What Plughub is, the package-first model, optional Backkit glue, and how the pieces fit together.',
    group: 'Start here',
    content: readme,
    githubPath: 'docs/README.md',
  },
  {
    slug: 'quickstart',
    title: 'Quickstart',
    description:
      'Install email packages, send your first message, opt into optional Hono HTTP, and add storage.',
    group: 'Start here',
    content: quickstart,
    githubPath: 'docs/quickstart.md',
  },
  {
    slug: 'concepts',
    title: 'Core concepts',
    description:
      'Capabilities, contracts, canonical runtime vs providers, optional Hono HTTP, Backkit glue, and swapping.',
    group: 'Reference',
    content: concepts,
    githubPath: 'docs/concepts.md',
  },
  {
    slug: 'cli',
    title: 'CLI reference',
    description:
      'Optional backkit commands, --http opt-in, metadata/backup behavior, JSON output, and registry discovery.',
    group: 'Reference',
    content: cli,
    githubPath: 'docs/cli.md',
  },
  {
    slug: 'registry',
    title: 'Registry',
    description:
      'What ships today, package metadata, independent versioning, and how to add a provider or capability.',
    group: 'Reference',
    content: registry,
    githubPath: 'docs/registry.md',
  },
  {
    slug: 'email-packages-migration',
    title: 'Email package migration',
    description:
      'Move legacy copied-source email projects to packages, replace createServer with createEmailApp, and use Backkit glue safely.',
    group: 'Reference',
    content: migration,
    githubPath: 'docs/email-packages-migration.md',
  },
  {
    slug: 'troubleshooting',
    title: 'Troubleshooting',
    description:
      'Known problems, documented fixes, and workarounds for packages, Backkit glue, and legacy projects.',
    group: 'Help',
    content: troubleshooting,
    githubPath: 'docs/troubleshooting.md',
  },
  {
    slug: 'community',
    title: 'Community',
    description: 'Where to ask questions, how issues are triaged, and the best ways to contribute.',
    group: 'Help',
    content: community,
    githubPath: 'docs/community.md',
  },
]

export function getDoc(slug: string): DocEntry | undefined {
  return docs.find((doc) => doc.slug === slug)
}

export function getDocNeighbors(slug: string): {
  previous?: DocEntry
  next?: DocEntry
} {
  const index = docs.findIndex((doc) => doc.slug === slug)
  if (index < 0) return {}
  return {
    previous: index > 0 ? docs[index - 1] : undefined,
    next: index < docs.length - 1 ? docs[index + 1] : undefined,
  }
}

export function readingTime(content: string): number {
  const words = content.trim().split(/\s+/).length
  return Math.max(1, Math.round(words / 210))
}

export function editUrl(path: string): string {
  return `https://github.com/tobechi-dev/plughub_/edit/main/${path}`
}

export function rawUrl(path: string): string {
  return `https://raw.githubusercontent.com/tobechi-dev/plughub_/main/${path}`
}
