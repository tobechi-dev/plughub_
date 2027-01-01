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
  installCommand,
  libraryInstallCommand,
  libraryInstallPackages,
  providerCount,
} from '../lib/registry'
import { Link } from '../lib/router'

const TREE = `your-app/
├── src/
├── backend/
│   └── email/                  # optional Backkit glue
│       ├── .env                # mode 0600
│       ├── .env.example
│       ├── README.md
│       ├── backkit.json
│       ├── package.json        # @plughub_/email + provider only
│       ├── src/
│       │   └── email.ts        # thin glue, no copied runtime
│       ├── tests/
│       │   └── smoke.test.ts
│       └── tsconfig.json       # --http adds src/app.ts + src/main.ts
├── backkit.json
└── package.json`

const LIBRARY_SNIPPET = `import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())
const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'Sent in-process.',
})`

const emailProviderId =
  capabilityEntries.find((capability) => capability.manifest.id === 'email')?.providers[0]?.id ??
  'resend'
const PACKAGE_COMMAND = libraryInstallCommand('email', emailProviderId)
const GLUE_COMMAND = installCommand('email', emailProviderId)
const HTTP_GLUE_COMMAND = installCommand('email', emailProviderId, { http: true })

const REGISTRY_PACKAGES = Array.from(
  new Set(
    capabilityEntries.flatMap((capability) =>
      capability.providers.flatMap((provider) =>
        libraryInstallPackages(capability.manifest.id, provider.id),
      ),
    ),
  ),
)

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

const PACKAGE_FACTS: { label: string; value: string }[] = [
  {
    label: 'Runtime',
    value:
      'The canonical runtime owns shared schemas, errors, the bounded status store, and the service API. Providers implement config and transport.',
  },
  {
    label: 'HTTP',
    value:
      'None by default. Add optional @plughub_/email-hono and serve it yourself; SEC-02 remains open.',
  },
  {
    label: 'Updates',
    value:
      'Follow package.json and your lockfile. Keep one compatible @plughub_/email copy so error and type identity stay shared.',
  },
  {
    label: 'Storage',
    value:
      'In-process @plughub_/provider-storage-s3. Storage S3 migration is a separate follow-up.',
  },
]

const GLUE_FACTS: { label: string; value: string }[] = [
  {
    label: 'Output',
    value:
      'Thin project-owned glue in ./backend/<capability>/ that depends on the packages. No copied runtime.',
  },
  {
    label: 'Email default',
    value:
      'In-process package glue. --http opts into an app-owned Hono server with baseline loopback-first guardrails.',
  },
  {
    label: 'Updates',
    value: 'Update package dependencies, or regenerate with --force after a timestamped backup.',
  },
  {
    label: 'Storage legacy',
    value: 'Storage S3 keeps its legacy source-copy scaffold and runs in-process only.',
  },
]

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
            <p className="font-mono text-sm text-muted">Package-first backend registry for Node</p>

            <h1 className="display-1 mt-5 max-w-[12ch]">
              Backend plumbing you can install or generate.
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted md:text-[17px]">
              Plughub is an open-source, package-first registry of backend capabilities for Node.
              Install the canonical runtime and provider packages and import them in-process, or use
              the optional backkit CLI to generate thin project glue. Contracts stay open and
              providers stay replaceable.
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
                { value: 'Optional', label: 'Backkit glue' },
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
            <h2 className="display-2">Packages own the runtime. Backkit is optional glue.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Install the canonical runtime and provider packages and import them in-process. When
              you want project files checked in, the optional Backkit CLI generates thin glue that
              depends on those packages.
            </p>
          </div>

          <div className="sheet mt-10 grid overflow-hidden rounded-[6px] lg:grid-cols-2">
            <article className="flex min-w-0 flex-col p-5 sm:p-7">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-rule bg-paper text-ink">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="display-3">Packages</h3>
                  <p className="font-mono text-xs text-muted">npm package · in-process primary</p>
                </div>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                Email is package-first: <code className="inline-code">@plughub_/email</code> owns
                shared schemas, errors, the bounded status store, and the service API; Resend and
                SMTP provider packages own only their config and transport. Add optional{' '}
                <code className="inline-code">@plughub_/email-hono</code> when you need HTTP routes
                — provider packages never start a server.
              </p>
              <CopyCommand command={PACKAGE_COMMAND} tone="light" size="sm" className="mt-5" />
              <FactList facts={PACKAGE_FACTS} />

              <div className="mt-5 min-w-0 flex-1">
                <p className="font-mono text-xs text-muted">What the import looks like</p>
                <CodeBlock
                  code={LIBRARY_SNIPPET}
                  lang="ts"
                  title="In-process package usage"
                  className="mt-2"
                />
                <p className="mt-5 font-mono text-xs text-muted">Packages in the registry</p>
                <ul className="mt-1.5 border-t border-rule font-mono text-sm text-ink/85">
                  {REGISTRY_PACKAGES.map((packageName) => (
                    <li key={packageName} className="break-all border-b border-rule py-2">
                      {packageName}
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to="/docs/quickstart"
                className="mt-5 inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
              >
                Package quickstart
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>

            <article className="flex min-w-0 flex-col border-t border-rule p-5 sm:p-7 lg:border-l lg:border-t-0">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-rule bg-paper text-ink">
                  <Terminal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="display-3">Optional Backkit glue</h3>
                  <p className="font-mono text-xs text-muted">backkit CLI · thin project files</p>
                </div>
              </div>
              <p className="mt-4 text-[15px] leading-relaxed text-muted">
                <code className="inline-code">backkit add email</code> writes project-owned glue in{' '}
                <code className="inline-code">./backend/email/</code> that depends on the packages.
                It defaults to in-process; <code className="inline-code">--http</code> explicitly
                adds an app-owned HTTP bootstrap with loopback defaults, request guardrails, and
                warnings.
              </p>
              <div className="mt-5 space-y-2.5">
                <CopyCommand command={GLUE_COMMAND} tone="light" size="sm" />
                <div>
                  <p className="mb-1 font-mono text-xs text-muted">
                    Explicit HTTP opt-in · app-owned server
                  </p>
                  <CopyCommand command={HTTP_GLUE_COMMAND} tone="light" size="sm" />
                </div>
              </div>
              <FactList facts={GLUE_FACTS} />

              <div className="mt-5 min-w-0 flex-1">
                <p className="font-mono text-xs text-muted">What lands in your repo</p>
                <ScrollRegion
                  label="Backkit glue file tree"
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
          </div>

          <div className="mt-5 max-w-3xl space-y-2.5 text-sm leading-relaxed text-muted">
            <p>
              Everything in the registry is{' '}
              <strong className="font-medium text-ink">experimental</strong>. Package versions are
              independent and provider packages declare explicit compatible canonical ranges; check
              npm for published versions. Legacy copied-source projects are frozen snapshots with a{' '}
              <Link
                to="/docs/email-packages-migration"
                className="font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                documented migration path
              </Link>
              .
            </p>
            <p>
              Email packages never start an HTTP server. Optional{' '}
              <code className="inline-code">@plughub_/email-hono</code> exports{' '}
              <code className="inline-code">createEmailApp(service)</code> and adds no
              authentication, authorization, rate limiting, body-size limit, or TLS —{' '}
              <strong className="font-medium text-ink">SEC-02 remains open</strong>. Backkit{' '}
              <code className="inline-code">--http</code> adds baseline loopback-first guardrails
              and warnings, not full hardening.{' '}
              <Link
                to="/docs/concepts"
                className="font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                Read the concepts
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section id="swap" className="border-b border-rule bg-paper-2/50">
        <div className="page-shell py-16 md:py-20">
          <div className="max-w-2xl">
            <h2 className="display-2">The seam is the contract. Know what a swap costs.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Packages share canonical contract shapes. An app-owned HTTP service keeps caller code
              untouched across swaps; an in-process import also carries the provider's config type.
              Optional Backkit glue is generated from the same registry metadata.
            </p>
          </div>

          <div className="mt-10">
            <SwapDemo />
          </div>

          <dl className="mt-8 grid gap-6 border-t border-rule pt-6 sm:grid-cols-3">
            <div>
              <dt className="font-medium text-ink">Optional Hono HTTP adapter</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                @plughub_/email-hono exports createEmailApp(service), a service-only Hono app with
                POST /emails, GET /emails/:id, and GET /health. It does not listen or add
                authentication, rate limits, body limits, or TLS — SEC-02 remains open.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Backkit glue is optional</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                backkit add email defaults to in-process package glue with no copied runtime. --http
                explicitly adds an app-owned bootstrap with loopback default, body cap, timeout,
                concurrency bound, graceful shutdown, and warnings.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Storage stays legacy</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">
                @plughub_/provider-storage-s3 and the legacy source-copy Backkit scaffold both run
                in-process against S3-compatible endpoints. No HTTP server exists yet, and Storage
                migration is a separate follow-up.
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
                  <code className="inline-code">/llms.txt</code> for package-first guidance,
                  optional Backkit behavior, and SEC-02 caveats.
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
                href="https://www.npmjs.com/package/@plughub_/email"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-signal-deep"
              >
                @plughub_/email on npm
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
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
            <h2 className="display-2 text-paper">
              Start with the packages. Generate glue only if you want it.
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-code-muted">
              Pick email or storage in the registry console above. Install the canonical runtime and
              a provider package, send a first message in-process, or opt into Backkit glue when you
              want a project directory. Email HTTP is optional and app-owned; everything is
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
