import { ArrowUpRight, Check, FileCode, Lock, Package } from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
import { StatusBadge } from '../components/StatusBadge'
import { buttonClass } from '../components/ui/Button'
import { ScrollRegion } from '../components/ui/ScrollRegion'
import { GITHUB_URL, usePageMeta } from '../lib/meta'
import {
  capabilityEntries,
  installCommand,
  libraryFactoryName,
  libraryInstallCommand,
  providerCount,
} from '../lib/registry'
import type { CapabilityEntry, ConfigField, RegistryProvider } from '../lib/registry-types'
import { Link } from '../lib/router'

const INTEGRATION: Record<string, string> = {
  email: 'Scaffold: HTTP or in-process · npm: library',
  storage: 'In-process only · scaffold or npm',
}

const DESCRIPTION =
  'Browse the Plughub registry: email through Resend or SMTP, and S3-compatible storage. Every entry is generated from the repository manifests and ships as scaffolded source and as an npm package.'

function githubContract(capabilityId: string, path: string): string {
  return `${GITHUB_URL}/blob/main/registry/${capabilityId}/${path.replace(/^\.\//, '')}`
}

function formatFieldType(field: ConfigField): string {
  if (field.type === 'enum' && field.values?.length) return `enum(${field.values.join(' | ')})`
  return field.type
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

          {capability.manifest.id === 'email' && (
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              The scaffolded HTTP entry point separately reads{' '}
              <code className="inline-code">PORT</code> (default 8787). It is not part of the
              provider config schema, and importing the npm package never starts an HTTP server.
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
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-sans text-muted underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-signal-deep"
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
          <p className="font-mono text-xs text-muted">Scaffold · code generation</p>
          <CopyCommand
            command={installCommand(capability.manifest.id, provider.id)}
            tone="light"
            size="sm"
            className="mt-1.5"
          />
          <p className="mt-5 font-mono text-xs text-muted">Library · npm package</p>
          <CopyCommand
            command={libraryInstallCommand(capability.manifest.id, provider.id)}
            tone="light"
            size="sm"
            className="mt-1.5"
          />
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
                ? 'Ships a .env.example, so the CLI copies it to .env during scaffolding.'
                : 'No .env.example ships; create .env yourself for a scaffold, or set the variables in your runtime.'}
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              Scaffolded source is editable and committable. The npm package exports the same{' '}
              {factory ?? 'service'} factory and loadConfig for in-process use.
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal-deep" aria-hidden="true" />
              In library mode, loadConfig() reads process.env; load .env with your runtime or pass a
              config object directly.
            </li>
          </ul>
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
                The registry behind the CLI and the npm packages.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
                Every capability, provider, export, and environment variable on this page is
                generated from the repository manifests at build time. Each provider ships two ways:
                scaffolded TypeScript source via backkit, or the same implementation as an
                in-process npm package.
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
              <p className="font-mono text-xs text-muted">List the registry</p>
              <CopyCommand
                command="npx @plughub_/backkit list"
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs text-muted">Install a provider package</p>
              <CopyCommand
                command="npm install @plughub_/provider-email-resend"
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            {statuses.includes('experimental')
              ? 'Experimental contracts can change between minor versions. Published packages share that status.'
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
                Providers need contract tests and a side-effect-free library entry point so the same
                implementation can ship as scaffolded source and as an npm package.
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
