// biome-ignore-all lint/a11y/noNoninteractiveTabindex: scrollable registry output must be keyboard focusable
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Bug,
  Check,
  ExternalLink,
  HeartHandshake,
  MessagesSquare,
  Package,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
import { StatusBadge } from '../components/StatusBadge'
import { SwapDemo } from '../components/SwapDemo'
import { docs } from '../lib/docs'
import { GITHUB_URL, NPM_URL, SITE_DESCRIPTION, usePageMeta } from '../lib/meta'
import {
  capabilityCount,
  capabilityEntries,
  installCommand,
  libraryInstallCommand,
  providerCount,
  providerMode,
} from '../lib/registry'
import { Link } from '../lib/router'

const LIST_OUTPUT = `ID       NAME     VERSION  STATUS        PROVIDERS
───────  ───────  ───────  ────────────  ────────────
email    Email    0.1.0    experimental  resend, smtp
storage  Storage  0.1.0    experimental  s3`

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

const CONTRACT_SURFACE = capabilityEntries.flatMap((capability) =>
  (capability.manifest.exports ?? []).map((entry) => `${entry.name}()`),
)

const LIBRARY_SNIPPET = `import { createEmailService, loadConfig } from '@plughub_/provider-email-resend'

const email = createEmailService(loadConfig())
const result = await email.sendEmail({
  from: { address: 'you@example.com' },
  to: [{ address: 'dev@example.com' }],
  subject: 'Hello from Plughub',
  text: 'Sent in-process.',
})`

const COMMUNITY_LINKS = [
  {
    title: 'Ask a question',
    description:
      'GitHub Discussions is for “how do I…” questions, ideas, and showing what you built.',
    href: `${GITHUB_URL}/discussions`,
    icon: MessagesSquare,
    action: 'Open Discussions',
  },
  {
    title: 'Report a bug',
    description:
      'Use the bug template with a command, expected result, and the smallest reproduction you have.',
    href: `${GITHUB_URL}/issues/new/choose`,
    icon: Bug,
    action: 'Open an issue',
  },
  {
    title: 'Contribute a fix',
    description:
      'Focused pull requests with a test or a clear reproduction get reviewed fastest. Issues labelled good first issue are scoped for newcomers.',
    href: `${GITHUB_URL}/blob/main/CONTRIBUTING.md`,
    icon: HeartHandshake,
    action: 'Read CONTRIBUTING.md',
  },
  {
    title: 'Report a vulnerability',
    description:
      'Follow the security policy instead of opening a public issue. Include the affected version and a repro.',
    href: `${GITHUB_URL}/blob/main/SECURITY.md`,
    icon: ShieldCheck,
    action: 'Read SECURITY.md',
  },
]

function SectionHeading({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string
  title: string
  body?: string
  action?: { label: string; to: string }
}) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="eyebrow">
          <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
          {eyebrow}
        </p>
        <h2 className="mt-4 font-display text-4xl font-bold leading-[1.02] tracking-[-0.035em] md:text-5xl">
          {title}
        </h2>
        {body && <p className="mt-4 text-[15px] leading-relaxed text-muted md:text-base">{body}</p>}
      </div>
      {action && (
        <Link
          to={action.to}
          className="group inline-flex shrink-0 items-center gap-2 border-b border-ink/25 pb-1 font-mono text-[11px] uppercase tracking-[0.13em] text-ink transition-colors hover:border-ink"
        >
          {action.label}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  )
}

export function Home() {
  usePageMeta('Plughub', SITE_DESCRIPTION)

  return (
    <>
      <section className="hero-canvas border-b border-rule">
        <div className="page-shell grid items-center gap-12 py-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:py-20">
          <div className="min-w-0 rise-in">
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
              Package-first backend registry
            </p>

            <h1 className="mt-5 max-w-[14ch] font-display text-[clamp(2.6rem,7.4vw,5.6rem)] font-bold leading-[0.93] tracking-[-0.05em] sm:max-w-[13ch]">
              Backend plumbing you can <span className="hero-mark">install or generate.</span>
            </h1>

            <p className="mt-6 max-w-lg text-[16px] leading-relaxed text-muted md:text-[17px]">
              Plughub is an open-source, package-first registry of backend capabilities for Node.
              Install the canonical runtime and provider packages and import them in-process, or use
              the optional backkit CLI to generate thin project glue. Contracts stay open and
              providers stay replaceable.
            </p>

            <div className="mt-8 w-full max-w-xl space-y-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  Packages · primary
                </p>
                <CopyCommand
                  command="npm install @plughub_/email @plughub_/provider-email-resend"
                  className="mt-1.5 w-full"
                />
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  Optional Backkit glue · in-process default
                </p>
                <CopyCommand
                  command="npx @plughub_/backkit add email --provider resend"
                  tone="light"
                  className="mt-1.5 w-full"
                />
              </div>
              <Link
                to="/docs/quickstart"
                className="group inline-flex w-full items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-5 py-3 text-[13.5px] font-semibold text-paper transition-colors hover:bg-paper hover:text-ink sm:w-auto"
              >
                Read the quickstart
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-rule pt-5 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-8 sm:gap-y-3">
              {[
                { value: String(capabilityCount), label: 'capabilities' },
                { value: String(providerCount), label: 'providers' },
                { value: 'Apache-2.0', label: 'license' },
                { value: 'Optional', label: 'Backkit glue' },
              ].map((fact) => (
                <div
                  key={fact.label}
                  className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2"
                >
                  <dt className="font-display text-lg font-semibold tracking-tight">
                    {fact.value}
                  </dt>
                  <dd className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                    {fact.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative min-w-0 rise-in-late">
            <div
              aria-hidden="true"
              className="absolute -inset-3 -z-10 rounded-2xl border border-rule bg-paper-2/60"
            />
            <div className="min-w-0 max-w-full overflow-hidden rounded-xl border border-ink/80 bg-[#10130f] shadow-[0_24px_60px_-30px_rgba(16,19,15,0.6)]">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/60">
                  <span className="flex shrink-0 gap-1.5" aria-hidden="true">
                    <span className="h-2 w-2 rounded-full bg-white/15" />
                    <span className="h-2 w-2 rounded-full bg-white/15" />
                    <span className="h-2 w-2 rounded-full bg-accent/70" />
                  </span>
                  <span className="truncate">backkit — list</span>
                </div>
                <span className="shrink-0 rounded border border-accent/25 bg-accent/10 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-accent">
                  real output
                </span>
              </div>
              <div className="px-3 py-4 sm:px-5 sm:py-5">
                <p className="font-mono text-[12.5px] text-white/60">
                  <span className="text-accent">$</span> npx @plughub_/backkit list
                </p>
                <div className="relative mt-3 min-w-0">
                  <section
                    aria-label="backkit list output"
                    tabIndex={0}
                    className="max-w-full overflow-x-auto overscroll-x-contain"
                  >
                    <pre className="font-mono text-[10.5px] leading-5 text-[#e8eadf] sm:text-[12px] sm:leading-6">
                      {LIST_OUTPUT}
                    </pre>
                  </section>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-gradient-to-l from-[#10130f] via-[#10130f]/80 to-transparent sm:hidden"
                  />
                </div>
                <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/50 sm:hidden">
                  Swipe to see all columns
                </p>
              </div>
              <div className="border-t border-white/10 px-3 py-4 sm:px-5">
                <p className="font-mono text-[11px] leading-relaxed text-white/55">
                  Packages are the runtime: email providers depend on{' '}
                  <span className="text-white/70">@plughub_/email</span>, and{' '}
                  <span className="text-white/70">@plughub_/email-hono</span> is optional app-owned
                  HTTP. Backkit is optional glue; Storage S3 keeps its legacy source-copy scaffold.
                  Registry data is read when this site builds.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-rule bg-paper-2/60">
          <div className="page-shell flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:gap-6">
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Contract surface
            </span>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11.5px] text-ink/70">
              {CONTRACT_SURFACE.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-ink/30" aria-hidden="true" />
                  {item}
                </span>
              ))}
            </div>
            <span className="sm:ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              Exports declared in capability manifests
            </span>
          </div>
        </div>
      </section>

      <section className="border-b border-rule">
        <div className="page-shell grid gap-10 py-16 md:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
              Why it exists
            </p>
            <h2 className="mt-4 max-w-md font-display text-4xl font-bold leading-[1.02] tracking-[-0.035em] md:text-5xl">
              A registry, not another platform.
            </h2>
            <div className="mt-8 rounded-lg border border-rule bg-paper-2 p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                What Plughub is not
              </p>
              <ul className="mt-3 space-y-2 text-[13.5px] text-ink/85">
                {[
                  'Not a hosted backend or a database.',
                  'Not a framework you build inside of.',
                  'Not a hosted runtime in your request path.',
                  'Not a promise that experimental contracts are frozen.',
                ].map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full bg-ink/50" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-5 text-[15.5px] leading-[1.75] text-muted">
            <p>
              Most backend tools ask you to move your data path onto their runtime. Plughub does the
              opposite. It publishes packages and contracts you own in your own process: install the
              canonical runtime and a provider package, or use the optional backkit CLI to generate
              thin project glue that depends on those packages.
            </p>
            <p>
              Email is package-first. <code className="inline-code">@plughub_/email</code> owns the
              shared schemas, errors, bounded status store, service API, and provider-authoring API.
              Resend and SMTP provider packages depend on it and own only their configuration and
              transport. Optional HTTP routes live in{' '}
              <code className="inline-code">@plughub_/email-hono</code>; Storage talks to any
              S3-compatible endpoint, including MinIO and Cloudflare R2, through its provider
              package or legacy source-copy scaffold.
            </p>
            <p>
              The trade-off is honest. Everything in the registry is currently{' '}
              <strong className="font-semibold text-ink">experimental</strong>. Package versions are
              independent and provider packages declare explicit compatible canonical ranges.
              Backkit email glue is thin and optional: update its package dependencies, or
              regenerate with <code className="inline-code">--force</code> after a backup. Legacy
              copied-source projects are frozen snapshots with a documented migration path.
            </p>
            <Link
              to="/docs/concepts"
              className="group inline-flex items-center gap-2 border-b border-ink/25 pb-1 font-mono text-[11px] uppercase tracking-[0.13em] text-ink transition-colors hover:border-ink"
            >
              Read the concepts
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>

      <section id="how" className="border-b border-rule bg-paper-2/40">
        <div className="page-shell py-16 md:py-24">
          <SectionHeading
            eyebrow="How it works"
            title="Install the packages. Generate optional glue."
            body="Packages own the runtime. Backkit is an optional installer and glue generator that writes thin, project-owned files depending on those packages."
          />

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <article className="flex min-w-0 flex-col rounded-xl border border-rule bg-paper p-5 sm:p-6 md:p-7">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  01 · Packages
                </span>
                <Package className="h-4 w-4 shrink-0 text-muted" />
              </div>
              <h3 className="mt-5 break-words font-display text-[26px] font-semibold tracking-[-0.02em]">
                Install the runtime and provider packages.
              </h3>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                Install <code className="inline-code">@plughub_/email</code> with a provider such as{' '}
                <code className="inline-code">@plughub_/provider-email-resend</code>, then import{' '}
                <code className="inline-code">createEmailService</code> and{' '}
                <code className="inline-code">loadConfig</code> in-process. Add optional{' '}
                <code className="inline-code">@plughub_/email-hono</code> only when you need HTTP
                routes; provider packages never start a server.
              </p>
              <CopyCommand
                command="npm install @plughub_/email @plughub_/provider-email-resend"
                tone="light"
                size="sm"
                className="mt-6"
              />
              <pre className="mt-3 min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-rule bg-paper-2 p-4 font-mono text-[11.5px] leading-5 text-ink/85">
                {LIBRARY_SNIPPET}
              </pre>
              <p className="mt-4 flex-1 text-[12.5px] leading-relaxed text-muted">
                Updates follow <code className="inline-code">package.json</code> and your lockfile.
                Keep one compatible <code className="inline-code">@plughub_/email</code> copy so{' '}
                <code className="inline-code">EmailError</code>, schemas, and types keep shared
                identity.
              </p>
              <Link
                to="/docs/quickstart"
                className="group mt-5 inline-flex items-center gap-2 self-start border-b border-ink/25 pb-1 font-mono text-[11px] uppercase tracking-[0.13em] text-ink transition-colors hover:border-ink"
              >
                Package quickstart
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </Link>
            </article>

            <article className="flex min-w-0 flex-col rounded-xl border border-rule bg-paper p-5 sm:p-6 md:p-7">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  02 · Optional Backkit glue
                </span>
                <Terminal className="h-4 w-4 shrink-0 text-muted" />
              </div>
              <h3 className="mt-5 break-words font-display text-[26px] font-semibold tracking-[-0.02em]">
                Generate a thin project when you want files.
              </h3>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                <code className="inline-code">backkit add email</code> writes project-owned glue in{' '}
                <code className="inline-code">./backend/email/</code> that depends on the packages.
                It defaults to in-process; <code className="inline-code">--http</code> explicitly
                adds an app-owned HTTP bootstrap with loopback defaults, request guardrails, and
                security warnings.
              </p>
              <CopyCommand
                command="npx @plughub_/backkit add email --provider resend"
                tone="light"
                size="sm"
                className="mt-6"
              />
              <p className="mt-4 flex-1 text-[12.5px] leading-relaxed text-muted">
                <code className="inline-code">--force</code> backs up the existing directory to a
                sibling timestamped backup first; <code className="inline-code">.env</code> is
                preserved for the same provider or saved as{' '}
                <code className="inline-code">.env.bak</code> (mode 0600) on a provider switch. No
                runtime source is copied, and missing package metadata fails clearly instead of
                falling back to a source copy.
              </p>
              <Link
                to="/docs/cli"
                className="group mt-5 inline-flex items-center gap-2 self-start border-b border-ink/25 pb-1 font-mono text-[11px] uppercase tracking-[0.13em] text-ink transition-colors hover:border-ink"
              >
                CLI reference
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </Link>
            </article>
          </div>

          <div className="mt-6 grid gap-6 rounded-xl border border-rule bg-paper p-6 md:grid-cols-[0.85fr_1.15fr] md:p-8">
            <div className="min-w-0">
              <p className="eyebrow">
                <Package className="h-3 w-3" aria-hidden="true" />
                Generated glue
              </p>
              <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em]">
                Glue, not a copied runtime.
              </h3>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                Email generation writes a private local{' '}
                <code className="inline-code">package.json</code> depending only on{' '}
                <code className="inline-code">@plughub_/email</code> and the selected provider, thin{' '}
                <code className="inline-code">src/email.ts</code> glue, config/tests, and a{' '}
                <code className="inline-code">backkit.json</code> metadata record.{' '}
                <code className="inline-code">--http</code> adds{' '}
                <code className="inline-code">src/app.ts</code>,{' '}
                <code className="inline-code">src/main.ts</code>, Hono dependencies, and{' '}
                <code className="inline-code">dev</code>/<code className="inline-code">start</code>{' '}
                scripts. <code className="inline-code">--force</code> backs up the existing
                directory first. Storage S3 still uses its legacy source-copy scaffold (in-process
                only).
              </p>
              <Link
                to="/docs/cli"
                className="group mt-5 inline-flex items-center gap-2 border-b border-ink/25 pb-1 font-mono text-[11px] uppercase tracking-[0.13em] text-ink transition-colors hover:border-ink"
              >
                CLI reference
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
            <pre className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-rule bg-paper-2 p-5 font-mono text-[12.5px] leading-6 text-ink/85">
              {TREE}
            </pre>
          </div>
        </div>
      </section>

      <section id="registry" className="border-b border-rule">
        <div className="page-shell py-16 md:py-24">
          <SectionHeading
            eyebrow="The registry"
            title="One registry, package-first with optional glue."
            body="These cards come from the same manifests the CLI and packages use. Email is package-first with optional Backkit glue; Storage S3 offers a package and a legacy source-copy scaffold."
            action={{ label: 'Browse the registry', to: '/registry' }}
          />

          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {capabilityEntries.map((capability, index) => {
              const firstProvider = capability.providers[0]
              const isEmail = capability.manifest.id === 'email'
              const command = installCommand(
                capability.manifest.id,
                capability.providers.length > 1 ? firstProvider?.id : undefined,
              )

              return (
                <article
                  key={capability.manifest.id}
                  className="group flex min-w-0 flex-col rounded-xl border border-rule bg-paper transition-colors hover:border-rule-strong"
                >
                  <div className="flex flex-col gap-3 border-b border-rule px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-6">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                        {String(index + 1).padStart(2, '0')} · capability
                      </p>
                      <h3 className="mt-2 break-words font-display text-2xl font-bold tracking-[-0.03em] sm:text-3xl">
                        <Link to={`/registry#capability-${capability.manifest.id}`}>
                          {capability.manifest.name}
                        </Link>
                      </h3>
                      <p className="mt-1 font-mono text-[11px] text-muted">
                        {capability.manifest.id} · v{capability.manifest.version}
                      </p>
                    </div>
                    <StatusBadge
                      status={capability.manifest.status}
                      className="shrink-0 self-start"
                    />
                  </div>

                  <div className="flex flex-1 flex-col px-5 py-5 sm:px-6">
                    <p className="break-words text-[14px] leading-relaxed text-muted">
                      {capability.manifest.description}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {capability.providers.map((provider) => (
                        <span
                          key={provider.id}
                          className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full border border-rule bg-paper-2 px-2.5 py-1 text-[12px]"
                        >
                          <span className="font-medium">{provider.name}</span>
                          <span className="min-w-0 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
                            {providerMode(provider)}
                          </span>
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto space-y-3 pt-6">
                      <div>
                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">
                          Packages · npm install
                        </p>
                        <div className="mt-1.5 space-y-1.5">
                          {capability.providers.map((provider) => (
                            <CopyCommand
                              key={provider.id}
                              command={libraryInstallCommand(capability.manifest.id, provider.id)}
                              tone="light"
                              size="sm"
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">
                          {isEmail
                            ? 'Optional Backkit glue · in-process default'
                            : 'Legacy Backkit scaffold · source copy'}
                        </p>
                        <CopyCommand command={command} tone="light" size="sm" className="mt-1.5" />
                      </div>
                      {isEmail && firstProvider && (
                        <div>
                          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">
                            Optional HTTP opt-in · app-owned server
                          </p>
                          <CopyCommand
                            command={`npx @plughub_/backkit add email --provider ${firstProvider.id} --http`}
                            tone="light"
                            size="sm"
                            className="mt-1.5"
                          />
                        </div>
                      )}
                      <p className="break-words font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                        {capability.providers.length > 1
                          ? `${capability.providers.length} providers · pass --provider to choose one`
                          : 'One provider · package install or legacy source-copy scaffold'}
                      </p>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted">
              <Check className="mr-1.5 inline h-3.5 w-3.5 text-ink" />
              Email packages never start an HTTP server. Optional{' '}
              <code className="inline-code">@plughub_/email-hono</code> exports{' '}
              <code className="inline-code">createEmailApp(service)</code> and adds no auth, rate
              limit, body cap, or TLS — SEC-02 remains open. Backkit{' '}
              <code className="inline-code">--http</code> adds baseline loopback-first guardrails
              and warnings, not full hardening. Storage is in-process only.
            </p>
            <a
              href={NPM_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink"
            >
              @plughub_/backkit on npm <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>

      <section className="border-b border-rule bg-paper-2/40">
        <div className="page-shell py-16 md:py-24">
          <SectionHeading
            eyebrow="Swapping providers"
            title="The seam is the contract. Be precise about the cost."
            body="Packages share canonical contract shapes. An app-owned HTTP service keeps caller code untouched across swaps; an in-process import also carries the provider's config type. Optional Backkit glue is generated from the same registry metadata."
          />

          <div className="mt-10">
            <SwapDemo />
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: Server,
                title: 'Optional Hono HTTP adapter',
                body: '@plughub_/email-hono exports createEmailApp(service), a service-only Hono app with POST /emails, GET /emails/:id, and GET /health. It does not listen or add auth, rate limits, body limits, or TLS — SEC-02 remains open.',
              },
              {
                icon: Terminal,
                title: 'Backkit glue is optional',
                body: 'backkit add email defaults to in-process package glue with no copied runtime. --http explicitly adds an app-owned bootstrap with loopback default, body cap, timeout, concurrency bound, graceful shutdown, and warnings.',
              },
              {
                icon: Boxes,
                title: 'Storage stays legacy',
                body: '@plughub_/provider-storage-s3 and the legacy source-copy Backkit scaffold both run in-process against S3-compatible endpoints. No HTTP server exists yet, and Storage migration is a separate follow-up.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-lg border border-rule bg-paper p-5">
                <item.icon className="h-4 w-4 text-muted" />
                <h3 className="mt-4 text-[15px] font-semibold">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-rule">
        <div className="page-shell py-16 md:py-24">
          <SectionHeading
            eyebrow="Documentation"
            title="Answers for the next question, not just the first one."
            body={`${docs.length} pages, kept in the repository as plain Markdown. Every page has a copy-as-Markdown button for pasting into an agent or an editor.`}
            action={{ label: 'All documentation', to: '/docs' }}
          />

          <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
            {docs.slice(0, 4).map((doc, index) => (
              <Link
                key={doc.slug}
                to={`/docs/${doc.slug}`}
                className="group flex flex-col bg-paper p-5 transition-colors hover:bg-paper-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-muted transition-colors group-hover:text-ink" />
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold tracking-[-0.02em]">
                  {doc.title}
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{doc.description}</p>
              </Link>
            ))}
          </div>

          <div className="mt-5 grid gap-5 rounded-xl border border-ink bg-ink p-6 text-paper md:grid-cols-[1fr_auto] md:items-center md:p-7">
            <div>
              <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                <BookOpen className="h-3.5 w-3.5" /> For humans and agents
              </p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em]">
                Plain Markdown under the interface.
              </h3>
              <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-paper/60">
                The docs live in <code className="font-mono text-paper/85">docs/</code> on GitHub.
                The site adds routing and a table of contents; it does not rewrite the source. Point
                an agent at <code className="font-mono text-paper/85">/llms.txt</code> for the map.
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
                Docs on GitHub <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-rule bg-paper-2/40">
        <div className="page-shell py-16 md:py-24">
          <SectionHeading
            eyebrow="Community"
            title="Built in the open, with the boring parts documented."
            body="No Discord server to keep up with. Questions, bugs, proposals, and fixes live in the repository where the code does."
            action={{ label: 'Community guide', to: '/docs/community' }}
          />

          <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-2">
            {COMMUNITY_LINKS.map((item) => (
              <a
                key={item.title}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col bg-paper p-6 transition-colors hover:bg-paper-2"
              >
                <div className="flex items-center justify-between">
                  <item.icon className="h-4 w-4 text-muted" />
                  <ArrowUpRight className="h-4 w-4 text-muted transition-colors group-hover:text-ink" />
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em]">
                  {item.title}
                </h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted">
                  {item.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                  {item.action}
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink text-paper">
        <div aria-hidden="true" className="hero-canvas-dark absolute inset-0 opacity-70" />
        <div className="page-shell relative grid gap-8 py-16 md:grid-cols-[1.2fr_0.8fr] md:items-end md:py-24">
          <div>
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              <Package className="h-3.5 w-3.5" /> {capabilityCount} capabilities · {providerCount}{' '}
              providers
            </p>
            <h2 className="mt-4 max-w-2xl font-display text-4xl font-bold leading-[0.98] tracking-[-0.04em] md:text-6xl">
              Ship the backend. Install the packages, or generate the glue.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-paper/60">
              Start with email or storage. Install the packages and import them in-process, or let
              Backkit generate thin project glue when you want files. Email HTTP is optional and
              app-owned; everything is experimental, and the docs say what that costs.
            </p>
          </div>
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-paper/50">
                Packages · primary
              </p>
              <CopyCommand
                command="npm install @plughub_/email @plughub_/provider-email-resend"
                className="mt-1.5"
              />
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-paper/50">
                Optional Backkit glue
              </p>
              <CopyCommand command="npx @plughub_/backkit init" className="mt-1.5" />
            </div>
            <div className="flex flex-wrap gap-4 font-mono text-[10.5px] uppercase tracking-[0.12em]">
              <Link
                to="/docs/quickstart"
                className="text-paper/65 transition-colors hover:text-accent"
              >
                Quickstart →
              </Link>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="text-paper/65 transition-colors hover:text-accent"
              >
                GitHub →
              </a>
              <a
                href={`${GITHUB_URL}/discussions`}
                target="_blank"
                rel="noreferrer"
                className="text-paper/65 transition-colors hover:text-accent"
              >
                Discussions →
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
