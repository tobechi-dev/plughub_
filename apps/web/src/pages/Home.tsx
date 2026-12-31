import {
  ArrowRight,
  ArrowUpRight,
  Bug,
  ExternalLink,
  HeartHandshake,
  MessagesSquare,
  Package,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import { CodeBlock } from '../components/CodeBlock'
import { CopyCommand } from '../components/CopyCommand'
import { RegistryConsole } from '../components/RegistryConsole'
import { SwapDemo } from '../components/SwapDemo'
import { buttonClass } from '../components/ui/Button'
import { ScrollRegion } from '../components/ui/ScrollRegion'
import { docs } from '../lib/docs'
import { GITHUB_URL, NPM_URL, SITE_DESCRIPTION, usePageMeta } from '../lib/meta'
import {
  capabilityCount,
  capabilityEntries,
  libraryInstallCommand,
  providerCount,
} from '../lib/registry'
import { Link } from '../lib/router'

const TREE = `your-app/
├── src/
├── backend/
│   └── email/
│       ├── .env
│       ├── .env.example
│       ├── CHANGELOG.md
│       ├── LICENSE
│       ├── README.md
│       ├── backkit.json
│       ├── package.json
│       ├── provider.yaml
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts
│       │   ├── lib.ts
│       │   ├── main.ts
│       │   ├── ...
│       │   └── transports/
│       └── tests/
│           └── smoke.test.ts
├── backkit.json
└── package.json`

const LIBRARY_SNIPPET = `import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())`

const CONTRACT_SURFACE = capabilityEntries.flatMap((capability) =>
  (capability.manifest.exports ?? []).map((entry) => `${entry.name}()`),
)

const COMMUNITY_LINKS = [
  {
    title: 'Ask a question',
    description: 'How do I, ideas, and show-and-tell live in GitHub Discussions.',
    href: `${GITHUB_URL}/discussions`,
    icon: MessagesSquare,
  },
  {
    title: 'Report a bug',
    description: 'Include the command, expected result, and smallest reproduction.',
    href: `${GITHUB_URL}/issues/new/choose`,
    icon: Bug,
  },
  {
    title: 'Contribute a fix',
    description: 'Focused pull requests with a test or repro review fastest.',
    href: `${GITHUB_URL}/blob/main/CONTRIBUTING.md`,
    icon: HeartHandshake,
  },
  {
    title: 'Report a vulnerability',
    description: 'Follow the security policy instead of opening a public issue.',
    href: `${GITHUB_URL}/blob/main/SECURITY.md`,
    icon: ShieldCheck,
  },
]

const DELIVERY_FACTS: Record<'scaffold' | 'library', { label: string; value: string }[]> = {
  scaffold: [
    { label: 'Output', value: './backend/<capability>/ with source, tests, configs, backkit.json' },
    {
      label: 'Runs as',
      value: 'Email: HTTP service or in-process import. Storage: in-process only.',
    },
    {
      label: 'Updates',
      value: 'A snapshot. Regenerate with --force; there is no upgrade command.',
    },
    { label: 'Swap', value: 'Regenerate with --provider <id> --force, update .env, restart.' },
  ],
  library: [
    {
      label: 'Output',
      value: 'npm package in node_modules with the service factory and loadConfig',
    },
    {
      label: 'Runs as',
      value: 'In-process import. npm email packages never start an HTTP server.',
    },
    { label: 'Updates', value: 'Follows your lockfile like any other dependency.' },
    { label: 'Swap', value: 'Install the other package, change the import, update env vars.' },
  ],
}

function FactList({ facts }: { facts: { label: string; value: string }[] }) {
  return (
    <dl className="mt-5 divide-y divide-rule border-y border-rule text-sm">
      {facts.map((fact) => (
        <div key={fact.label} className="grid gap-0.5 py-2.5 sm:grid-cols-[5.5rem_1fr] sm:gap-3">
          <dt className="font-mono text-xs leading-5 text-muted">{fact.label}</dt>
          <dd className="leading-relaxed text-ink/85">{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Home() {
  usePageMeta('Plughub', SITE_DESCRIPTION)

  return (
    <>
      <section className="border-b border-rule">
        <div className="page-shell grid items-start gap-10 py-10 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-14 lg:py-16">
          <div className="min-w-0">
            <p className="font-mono text-sm text-muted">Open-source backend registry for Node</p>

            <h1 className="display-1 mt-5 max-w-[12ch]">
              Backend plumbing you can scaffold or import.
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted md:text-[17px]">
              Plughub publishes known-good provider implementations and contracts. Copy a provider's
              TypeScript into your repo with the backkit CLI, or install the same provider from npm
              and import it in-process.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/docs/quickstart" className={buttonClass({ variant: 'primary' })}>
                Read the quickstart
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/registry" className={buttonClass({ variant: 'secondary' })}>
                Browse the registry
              </Link>
            </div>

            <dl className="mt-9 flex flex-wrap gap-x-8 gap-y-4 border-t border-rule pt-5">
              {[
                { value: String(capabilityCount), label: 'capabilities' },
                { value: String(providerCount), label: 'providers' },
                { value: 'Apache-2.0', label: 'license' },
                { value: 'Experimental', label: 'contract status' },
              ].map((fact) => (
                <div key={fact.label} className="flex flex-col">
                  <dt className="order-2 font-mono text-xs text-muted">{fact.label}</dt>
                  <dd className="order-1 font-display text-xl font-semibold tracking-[-0.01em]">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="min-w-0">
            <RegistryConsole />
          </div>
        </div>

        <div className="border-t border-rule bg-paper-2">
          <div className="page-shell flex flex-col gap-2 py-4 md:flex-row md:items-center md:gap-6">
            <p className="shrink-0 font-mono text-xs text-muted">Contract exports</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-sm text-ink">
              {CONTRACT_SURFACE.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <Link
              to="/registry"
              className="inline-flex min-h-9 items-center gap-1.5 font-mono text-xs text-muted underline-offset-4 transition-colors hover:text-ink hover:underline md:ml-auto"
            >
              Declared in capability manifests
            </Link>
          </div>
        </div>
      </section>

      <section id="how" className="border-b border-rule">
        <div className="page-shell py-16 md:py-20">
          <div className="max-w-2xl">
            <h2 className="display-2">Two delivery modes, one registry entry.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Both paths share the same provider code and contract. Choose whether you want to own
              an editable copy of the source or pull updates through your package manager.
            </p>
          </div>

          <div className="sheet mt-10 grid overflow-hidden rounded-[6px] lg:grid-cols-2">
            <article className="flex min-w-0 flex-col p-5 sm:p-7">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-rule bg-paper text-ink">
                  <Terminal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="display-3">Scaffold</h3>
                  <p className="font-mono text-xs text-muted">backkit CLI · code generation</p>
                </div>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                Copy editable TypeScript, tests, and configuration into your repository.
              </p>
              <CopyCommand
                command="npx @plughub_/backkit add email --provider resend"
                tone="light"
                size="sm"
                className="mt-5"
              />
              <FactList facts={DELIVERY_FACTS.scaffold} />

              <div className="mt-5 min-w-0 flex-1">
                <p className="font-mono text-xs text-muted">What lands in your repo</p>
                <ScrollRegion
                  label="Scaffold output file tree"
                  className="code-scroll mt-2 rounded-[4px] border border-rule bg-paper"
                >
                  <pre className="p-4 font-mono text-xs leading-5 text-ink">{TREE}</pre>
                </ScrollRegion>
              </div>

              <Link
                to="/docs/cli"
                className="mt-5 inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
              >
                CLI reference
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>

            <article className="flex min-w-0 flex-col border-t border-rule p-5 sm:p-7 lg:border-l lg:border-t-0">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-rule bg-paper text-ink">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="display-3">Library</h3>
                  <p className="font-mono text-xs text-muted">npm package · in-process</p>
                </div>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                Install the same provider as a package and import the service factory directly.
              </p>
              <CopyCommand
                command="npm install @plughub_/provider-email-resend"
                tone="light"
                size="sm"
                className="mt-5"
              />
              <FactList facts={DELIVERY_FACTS.library} />

              <div className="mt-5 min-w-0 flex-1">
                <p className="font-mono text-xs text-muted">What the import looks like</p>
                <CodeBlock
                  code={LIBRARY_SNIPPET}
                  lang="ts"
                  title="In-process service factory"
                  className="mt-2"
                />
                <p className="mt-5 font-mono text-xs text-muted">Provider packages on npm</p>
                <ul className="mt-1.5 border-t border-rule font-mono text-sm text-ink/85">
                  {capabilityEntries.flatMap((capability) =>
                    capability.providers.map((provider) => (
                      <li
                        key={`${capability.manifest.id}-${provider.id}`}
                        className="break-all border-b border-rule py-2"
                      >
                        {libraryInstallCommand(capability.manifest.id, provider.id).replace(
                          'npm install ',
                          '',
                        )}
                      </li>
                    )),
                  )}
                </ul>
              </div>

              <Link
                to="/docs/quickstart"
                className="mt-5 inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
              >
                Library quickstart
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          </div>

          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted">
            Everything in the registry is{' '}
            <strong className="font-medium text-ink">experimental</strong>: contracts and packages
            can change in a minor version. A scaffold is a snapshot with no upgrade command; library
            packages update through your package manager.{' '}
            <Link
              to="/docs/concepts"
              className="font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
            >
              Read the concepts
            </Link>
            .
          </p>
        </div>
      </section>

      <section id="swap" className="border-b border-rule bg-paper-2/50">
        <div className="page-shell py-16 md:py-20">
          <div className="max-w-2xl">
            <h2 className="display-2">The seam is the contract. Know what a swap costs.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              An HTTP service keeps calling code untouched across provider swaps. An in-process
              import also carries the provider's config type, whether it comes from ./backend or
              from a package.
            </p>
          </div>

          <div className="mt-10">
            <SwapDemo />
          </div>

          <dl className="mt-8 grid gap-6 border-t border-rule pt-6 sm:grid-cols-3">
            <div>
              <dt className="font-medium text-ink">Email as a service</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                Run the scaffolded backend/email service and POST /emails, GET /emails/:id, or GET
                /health on port 8787. Any language can call it.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Email in-process</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                createEmailService comes from scaffolded source or @plughub_/provider-email-*. npm
                email packages never start an HTTP server.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Storage stays in-process</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                createStorageService talks to S3-compatible endpoints from generated source or
                @plughub_/provider-storage-s3. No HTTP server yet.
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="docs" className="border-b border-rule">
        <div className="page-shell grid gap-12 py-16 md:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="display-2">Documentation</h2>
                <p className="mt-3 text-base leading-relaxed text-muted">
                  {docs.length} pages kept as plain Markdown in the repository.
                </p>
              </div>
              <Link
                to="/docs"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                All documentation
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-6 border-t border-rule">
              {docs.map((doc) => (
                <Link
                  key={doc.slug}
                  to={`/docs/${doc.slug}`}
                  className="group grid gap-1 border-b border-rule py-3.5 transition-colors sm:grid-cols-[9.5rem_1fr_auto] sm:items-baseline sm:gap-4"
                >
                  <span className="text-[15px] font-medium text-ink transition-colors group-hover:text-signal-deep">
                    {doc.title}
                  </span>
                  <span className="text-sm leading-relaxed text-muted">{doc.description}</span>
                  <ArrowUpRight
                    className="hidden h-4 w-4 text-muted transition-colors group-hover:text-ink sm:block"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>

            <div className="mt-8 flex flex-col gap-4 rounded-[6px] border border-rule bg-paper-2 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold tracking-[-0.01em]">
                  Plain Markdown under the interface.
                </h3>
                <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
                  Every page copies as Markdown. Point an agent at{' '}
                  <code className="inline-code">/llms.txt</code> for the map.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <a href="/llms.txt" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                  Open llms.txt
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <a
                  href={`${GITHUB_URL}/tree/main/docs`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass({ variant: 'secondary', size: 'sm' })}
                >
                  Docs on GitHub
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="display-2">Community</h2>
            <p className="mt-3 text-base leading-relaxed text-muted">
              No chat server to keep up with. Questions, bugs, proposals, and fixes live in the
              repository where the code does.
            </p>

            <div className="mt-6 border-t border-rule">
              {COMMUNITY_LINKS.map((item) => (
                <a
                  key={item.title}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex gap-3 border-b border-rule py-4"
                >
                  <item.icon
                    className="mt-1 h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-signal-deep"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-medium text-ink transition-colors group-hover:text-signal-deep">
                        {item.title}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-ink"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-muted">
                      {item.description}
                    </span>
                  </span>
                </a>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1">
              <Link
                to="/docs/community"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                Community guide
              </Link>
              <a
                href={NPM_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                @plughub_/backkit on npm
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="surface-dark relative overflow-hidden bg-ink">
        <div className="page-shell flex flex-col gap-8 py-14 md:flex-row md:items-end md:justify-between md:py-20">
          <div className="max-w-2xl">
            <h2 className="display-2 text-paper">Start with one capability.</h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-code-muted">
              Pick email or storage in the registry console above, or read the quickstart to
              scaffold a provider, send a first message, and add storage. Both paths are
              experimental and the docs say what that costs.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to="/docs/quickstart" className={buttonClass({ variant: 'signal' })}>
              Read the quickstart
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className={buttonClass({ variant: 'outline-dark' })}
            >
              GitHub
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
