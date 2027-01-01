import { ArrowUpRight, Check, FileCode, Lock, Package } from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
import { StatusBadge } from '../components/StatusBadge'
import { buttonClass } from '../components/ui/Button'
import { ScrollRegion } from '../components/ui/ScrollRegion'
import { GITHUB_URL, usePageMeta } from '../lib/meta'
import {
  capabilityEntries,
  hasHttpIntegration,
  installCommand,
  libraryFactoryName,
  libraryInstallCommand,
  providerCount,
} from '../lib/registry'
import type {
  CapabilityEntry,
  ConfigField,
  PackageRef,
  RegistryProvider,
} from '../lib/registry-types'
import { Link } from '../lib/router'

const INTEGRATION: Record<string, string> = {
  email: 'Package-first · optional Hono HTTP · optional Backkit glue',
  storage: 'In-process only · package or legacy source-copy scaffold',
}

const DESCRIPTION =
  'Browse the Plughub registry: package-first email through Resend or SMTP with an optional Hono HTTP adapter, and S3-compatible storage. Every entry is generated from the repository manifests.'

const emailProviderId =
  capabilityEntries.find((capability) => capability.manifest.id === 'email')?.providers[0]?.id ??
  'resend'
const INSTALL_EXAMPLE = libraryInstallCommand('email', emailProviderId)

function githubContract(capabilityId: string, path: string): string {
  return `${GITHUB_URL}/blob/main/registry/${capabilityId}/${path.replace(/^\.\//, '')}`
}

function formatFieldType(field: ConfigField): string {
  if (field.type === 'enum' && field.values?.length) return `enum(${field.values.join(' | ')})`
  return field.type
}

function PackageRefPill({ name, range }: PackageRef) {
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 rounded-[3px] border border-rule bg-paper px-2 py-0.5 font-mono text-xs text-ink/85">
      <span className="break-all">{name}</span>
      <span className="text-muted">{range}</span>
    </span>
  )
}

function ProviderCard({
  capability,
  provider,
}: {
  capability: CapabilityEntry
  provider: RegistryProvider
}) {
  const entries = Object.entries(provider.config ?? {})
  const factory = libraryFactoryName(capability.manifest.id)
  const isEmail = capability.manifest.id === 'email'
  const supportsHttp = hasHttpIntegration(capability.manifest.id)
  const providerFlag = capability.providers.length > 1 ? provider.id : undefined
  const headingId = `provider-${capability.manifest.id}-${provider.id}-title`

  return (
    <article
      id={`provider-${capability.manifest.id}-${provider.id}`}
      aria-labelledby={headingId}
      className="min-w-0 scroll-mt-24 rounded-[6px] border border-rule bg-paper-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule px-5 py-5 md:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 id={headingId} className="display-3">
              {provider.name}
            </h3>
            <StatusBadge status={provider.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-muted">
            {capability.manifest.id}/{provider.id} · v{provider.version} · {provider.language}
          </p>
          <p className="mt-3 max-w-2xl break-words text-sm leading-relaxed text-muted">
            {provider.description}
          </p>
          {provider.packages && (
            <div className="mt-3 flex flex-wrap gap-2">
              <PackageRefPill
                name={provider.packages.provider.name}
                range={provider.packages.provider.range}
              />
              {provider.packages.canonical && (
                <PackageRefPill
                  name={provider.packages.canonical.name}
                  range={provider.packages.canonical.range}
                />
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {provider.selfHosted && (
            <span className="rounded-[3px] border border-rule bg-paper px-2 py-0.5 font-mono text-xs text-muted">
              Self-hosted
            </span>
          )}
          {provider.managed && (
            <span className="rounded-[3px] border border-rule bg-paper px-2 py-0.5 font-mono text-xs text-muted">
              Managed
            </span>
          )}
        </div>
      </div>

      <div className="grid min-w-0 gap-7 px-5 py-5 md:px-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted">Environment configuration</p>
          {entries.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No configuration fields are declared.</p>
          ) : (
            <ScrollRegion
              label={`${provider.name} environment variables`}
              className="doc-table-wrap mt-3"
            >
              <table className="doc-table">
                <thead>
                  <tr>
                    <th scope="col">Variable</th>
                    <th scope="col">Type</th>
                    <th scope="col">Required</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(([key, field]) => (
                    <tr key={key}>
                      <td>
                        <span className="flex items-center gap-1.5 font-mono text-[13px] text-ink">
                          {key}
                          {field.secret && (
                            <Lock
                              className="h-3.5 w-3.5 text-muted"
                              role="img"
                              aria-label="Secret"
                            />
                          )}
                        </span>
                        {field.description && (
                          <span className="mt-1 block text-xs leading-relaxed text-muted">
                            {field.description}
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-xs text-muted">{formatFieldType(field)}</td>
                      <td className="text-xs text-muted">
                        {field.required === false ? 'Optional' : 'Required'}
                        {field.default !== undefined && (
                          <span className="block font-mono text-xs">
                            default: {String(field.default)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollRegion>
          )}

          {isEmail && (
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              Email providers are library-first packages and never start an HTTP server. Only an
              optional Backkit <code className="inline-code">--http</code> scaffold (or your own
              server bootstrap) reads <code className="inline-code">HOST</code> (default{' '}
              <code className="inline-code">127.0.0.1</code>),{' '}
              <code className="inline-code">PORT</code> (default{' '}
              <code className="inline-code">8787</code>), and its request guardrail settings. None
              are provider configuration or <code className="inline-code">loadConfig()</code>{' '}
              fields.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs text-muted">
            {provider.deploy && (
              <span className="inline-flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5" aria-hidden="true" /> deploy:{' '}
                {provider.deploy.type}
              </span>
            )}
            {provider.contractTest && (
              <a
                href={`${GITHUB_URL}/blob/main/registry/${capability.manifest.id}/providers/${provider.id}/${provider.contractTest.replace(/^\.\//, '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 font-sans text-sm text-muted underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-signal-deep"
              >
                <FileCode className="h-3.5 w-3.5" aria-hidden="true" /> contract test
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {provider.deploy?.notes && (
            <p className="mt-3 break-words whitespace-pre-line rounded-[4px] border border-rule bg-paper px-3.5 py-3 text-[13px] leading-relaxed text-muted">
              {provider.deploy.notes.trim()}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <p className="font-mono text-xs text-muted">Packages · npm install</p>
          <CopyCommand
            command={libraryInstallCommand(capability.manifest.id, provider.id)}
            tone="light"
            size="sm"
            className="mt-1.5"
          />
          <p className="mt-5 font-mono text-xs text-muted">
            {isEmail
              ? 'Optional Backkit glue · in-process default'
              : 'Legacy Backkit scaffold · source copy'}
          </p>
          <CopyCommand
            command={installCommand(capability.manifest.id, providerFlag)}
            tone="light"
            size="sm"
            className="mt-1.5"
          />
          {supportsHttp && (
            <>
              <p className="mt-5 font-mono text-xs text-muted">
                Optional HTTP opt-in · app-owned server
              </p>
              <CopyCommand
                command={installCommand(capability.manifest.id, providerFlag, { http: true })}
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </>
          )}
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-muted">
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              {provider.selfHosted
                ? 'Can run against a local or self-managed service.'
                : 'Uses the vendor’s managed HTTP API.'}
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              {provider.envExample
                ? isEmail
                  ? 'Ships a .env.example; Backkit generates .env.example and .env (mode 0600) for its glue.'
                  : 'Ships a .env.example, copied to .env by the legacy scaffold.'
                : 'No .env.example ships; create .env yourself, or set the variables in your runtime.'}
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              {isEmail
                ? `The npm provider package exports ${factory ?? 'createEmailService'} and loadConfig and depends on @plughub_/email. It ships no HTTP server or copied runtime.`
                : `The npm package exports ${factory ?? 'createStorageService'} and loadConfig in-process. The legacy Backkit scaffold copies the same provider source.`}
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              loadConfig() reads process.env and does not load .env automatically; load it with your
              runtime or pass a config object directly.
            </li>
          </ul>
          {isEmail && (
            <p className="mt-4 rounded-[4px] border border-rule bg-paper px-3.5 py-3 text-[13px] leading-relaxed text-muted">
              <strong className="font-semibold text-ink">SEC-02 remains open.</strong> The optional
              @plughub_/email-hono adapter adds no authentication, authorization, rate limiting,
              body-size limit, loopback default, or TLS. Backkit --http adds baseline loopback-first
              guardrails and warnings, not full hardening. Do not expose HTTP publicly without
              separate controls.
            </p>
          )}
        </div>
      </div>
    </article>
  )
}

function CapabilitySection({ capability }: { capability: CapabilityEntry }) {
  const { manifest, providers } = capability
  const contracts = manifest.contracts ?? []
  const exports = manifest.exports ?? []
  const integration = INTEGRATION[manifest.id] ?? 'See the provider documentation'
  const packages = manifest.packages
  const headingId = `capability-${manifest.id}-title`

  return (
    <section
      id={`capability-${manifest.id}`}
      aria-labelledby={headingId}
      className="min-w-0 scroll-mt-24 border-t border-rule pt-12 first:border-t-0 first:pt-0"
    >
      <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_auto] lg:items-start">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted">
            {manifest.id} · v{manifest.version}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 id={headingId} className="display-2">
              {manifest.name}
            </h2>
            <StatusBadge status={manifest.status} />
          </div>
          <p className="mt-3 max-w-2xl break-words text-[15px] leading-relaxed text-muted">
            {manifest.description}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="text-ink">{integration}</span>
            {(manifest.tags ?? []).map((tag) => (
              <span key={tag} className="font-mono text-xs text-muted">
                #{tag}
              </span>
            ))}
          </div>

          {packages && (
            <div className="mt-4 min-w-0">
              <p className="font-mono text-xs text-muted">Package metadata · manifest ranges</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <PackageRefPill name={packages.canonical.name} range={packages.canonical.range} />
                {(packages.integrations ?? []).map((integrationEntry) => (
                  <PackageRefPill
                    key={integrationEntry.id}
                    name={integrationEntry.package.name}
                    range={integrationEntry.package.range}
                  />
                ))}
              </div>
              {packages.integrations?.length ? (
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  Integrations:{' '}
                  {packages.integrations
                    .map(
                      (entry) => `${entry.id} (${entry.mode}${entry.optional ? ', optional' : ''})`,
                    )
                    .join(', ')}
                  .{' '}
                  {packages.integrations.some((entry) => entry.hostDependencies?.length)
                    ? `Host dependencies: ${packages.integrations
                        .flatMap((entry) => entry.hostDependencies ?? [])
                        .map((dependency) => `${dependency.name} ${dependency.range}`)
                        .join(', ')}.`
                    : ''}
                </p>
              ) : null}
              <p className="mt-1.5 font-mono text-xs text-muted">
                Ranges are manifest metadata; check npm for published versions.
              </p>
            </div>
          )}

          {manifest.id === 'email' && (
            <p className="mt-4 max-w-2xl rounded-[4px] border border-rule bg-paper-2 px-3.5 py-3 text-[13px] leading-relaxed text-muted">
              <strong className="font-semibold text-ink">Security note:</strong> importing email
              packages never starts a server. Optional @plughub_/email-hono exports only
              createEmailApp(service): Hono and adds no authentication, authorization, sender or
              tenant policy, rate limiting, body-size limit, loopback default, or TLS. SEC-02
              remains open and is not resolved by this architecture.
            </p>
          )}
        </div>

        <dl className="grid min-w-0 gap-px overflow-hidden rounded-[6px] border border-rule bg-rule sm:grid-cols-2 lg:w-[420px] lg:max-w-full">
          <div className="min-w-0 bg-paper-2 p-4">
            <dt className="font-mono text-xs text-muted">Contracts</dt>
            <dd className="mt-1.5">
              <ul>
                {contracts.map((contract) => (
                  <li key={`${contract.type}-${contract.path}`}>
                    <a
                      href={githubContract(manifest.id, contract.path)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 font-mono text-sm text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
                    >
                      {contract.type}
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
          <div className="min-w-0 bg-paper-2 p-4">
            <dt className="font-mono text-xs text-muted">Exports</dt>
            <dd className="mt-2 break-words font-mono text-sm leading-relaxed text-ink">
              {exports.map((entry) => entry.name).join(', ')}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-8 grid min-w-0 gap-5">
        {providers.map((provider) => (
          <ProviderCard key={provider.id} capability={capability} provider={provider} />
        ))}
      </div>
    </section>
  )
}

export function RegistryPage() {
  usePageMeta('Registry', DESCRIPTION)
  const statuses = Array.from(new Set(capabilityEntries.map((entry) => entry.manifest.status)))

  return (
    <>
      <section className="border-b border-rule">
        <div className="page-shell py-10 md:py-14">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-sm text-muted"
          >
            <Link
              to="/"
              className="inline-flex min-h-9 items-center transition-colors hover:text-ink"
            >
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink">Registry</span>
          </nav>

          <div className="mt-5 grid min-w-0 gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
            <div className="min-w-0">
              <p className="font-mono text-sm text-muted">Generated from registry/*.yaml</p>
              <h1 className="display-2 mt-3 max-w-2xl">
                The registry behind the packages and optional CLI.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
                Every capability, provider, export, package range, and environment variable on this
                page is generated from the repository manifests at build time. Email is
                package-first with optional Backkit glue; Storage S3 offers a package and a legacy
                source-copy scaffold.
              </p>
            </div>

            <dl className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-4 border-y border-rule py-4 sm:grid-cols-4 lg:grid-cols-2">
              {[
                { label: 'Capabilities', value: String(capabilityEntries.length) },
                { label: 'Providers', value: String(providerCount) },
                { label: 'License', value: 'Apache-2.0' },
                { label: 'Status', value: statuses.join(', ') || '—' },
              ].map((stat) => (
                <div key={stat.label} className="min-w-0">
                  <dt className="font-mono text-xs text-muted">{stat.label}</dt>
                  <dd className="mt-0.5 break-words font-display text-lg font-semibold leading-tight tracking-[-0.01em]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="font-mono text-xs text-muted">Packages · install and import</p>
              <CopyCommand command={INSTALL_EXAMPLE} tone="light" size="sm" className="mt-1.5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs text-muted">Optional Backkit · list the registry</p>
              <CopyCommand
                command="npx @plughub_/backkit list"
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            {statuses.includes('experimental')
              ? 'Experimental contracts can change between minor versions. Package versions track independently; check npm for published versions.'
              : 'Contracts are considered stable.'}
          </p>

          <nav
            aria-label="Capabilities on this page"
            className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule pt-3"
          >
            <span className="font-mono text-xs text-muted">Jump to</span>
            {capabilityEntries.map((entry) => (
              <a
                key={entry.manifest.id}
                href={`#capability-${entry.manifest.id}`}
                className="inline-flex min-h-10 items-center gap-2 text-sm text-ink underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-signal-deep"
              >
                {entry.manifest.name}
                <span className="font-mono text-xs text-muted no-underline">
                  {entry.providers.length} {entry.providers.length === 1 ? 'provider' : 'providers'}
                </span>
              </a>
            ))}
          </nav>
        </div>
      </section>

      <div className="page-shell space-y-14 py-12 md:py-16">
        {capabilityEntries.map((capability) => (
          <CapabilitySection key={capability.manifest.id} capability={capability} />
        ))}

        <section className="surface-dark min-w-0 rounded-[6px] border border-white/12 bg-ink p-6 text-code-text md:p-8">
          <div className="grid min-w-0 gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <h2 className="display-3 text-paper">
                The registry grows through proposals, not press releases.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-code-muted">
                Open a capability or provider proposal before writing a large implementation.
                Package-first providers depend on the canonical runtime, keep a side-effect-free
                entry point, and ship focused tests. Optional HTTP adapters live in separate
                packages, and Backkit glue stays optional.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
              <a
                href={`${GITHUB_URL}/issues/new/choose`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass({ variant: 'signal' })}
              >
                Propose one
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link to="/docs/registry" className={buttonClass({ variant: 'outline-dark' })}>
                Registry guide
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
