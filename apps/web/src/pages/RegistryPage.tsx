import { ArrowUpRight, Boxes, Check, FileCode, Lock, Package } from 'lucide-react'
import { CopyCommand } from '../components/CopyCommand'
import { StatusBadge } from '../components/StatusBadge'
import { GITHUB_URL, usePageMeta } from '../lib/meta'
import {
  capabilityEntries,
  installCommand,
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

  return (
    <article
      id={`provider-${capability.manifest.id}-${provider.id}`}
      className="min-w-0 scroll-mt-24 rounded-xl border border-rule bg-paper"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule px-5 py-5 md:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-display text-2xl font-semibold tracking-[-0.02em]">
              {provider.name}
            </h3>
            <StatusBadge status={provider.status} />
          </div>
          <p className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">
            {capability.manifest.id}/{provider.id} · v{provider.version} · {provider.language}
          </p>
          <p className="mt-3 max-w-2xl break-words text-[13.5px] leading-relaxed text-muted">
            {provider.description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {provider.selfHosted && (
            <span className="rounded-full border border-rule bg-paper-2 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
              Self-hosted
            </span>
          )}
          {provider.managed && (
            <span className="rounded-full border border-rule bg-paper-2 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
              Managed
            </span>
          )}
        </div>
      </div>

      <div className="grid min-w-0 gap-6 px-5 py-5 md:px-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Environment configuration
          </p>
          {entries.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted">No configuration fields are declared.</p>
          ) : (
            <div className="mt-3 max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-lg border border-rule">
              <table className="w-full min-w-[420px] text-left text-[12.5px]">
                <thead className="bg-paper-2">
                  <tr className="border-b border-rule font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
                    <th className="px-3 py-2 font-medium">Variable</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Required</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(([key, field]) => (
                    <tr key={key} className="border-b border-rule/70 last:border-0">
                      <td className="px-3 py-2.5 align-top">
                        <span className="flex items-center gap-1.5 font-mono text-[11.5px] text-ink">
                          {key}
                          {field.secret && (
                            <Lock className="h-3 w-3 text-muted" aria-label="Secret" />
                          )}
                        </span>
                        {field.description && (
                          <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                            {field.description}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top font-mono text-[11px] text-muted">
                        {formatFieldType(field)}
                      </td>
                      <td className="px-3 py-2.5 align-top text-[11.5px] text-muted">
                        {field.required === false ? 'Optional' : 'Required'}
                        {field.default !== undefined && (
                          <span className="block font-mono text-[10.5px]">
                            default: {String(field.default)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {capability.manifest.id === 'email' && (
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              The scaffolded HTTP entry point separately reads{' '}
              <code className="inline-code">PORT</code> (default 8787). It is not part of the
              provider config schema, and importing the npm package never starts an HTTP server.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[10.5px] text-muted">
            {provider.deploy && (
              <span className="inline-flex items-center gap-1.5">
                <Package className="h-3 w-3" /> deploy: {provider.deploy.type}
              </span>
            )}
            {provider.contractTest && (
              <a
                href={`${GITHUB_URL}/blob/main/registry/${capability.manifest.id}/providers/${provider.id}/${provider.contractTest.replace(/^\.\//, '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
              >
                <FileCode className="h-3 w-3" /> contract test
                <ArrowUpRight className="h-2.5 w-2.5" />
              </a>
            )}
          </div>

          {provider.deploy?.notes && (
            <p className="mt-3 break-words whitespace-pre-line rounded-lg border border-rule bg-paper-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
              {provider.deploy.notes.trim()}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Scaffold · code generation
          </p>
          <CopyCommand
            command={installCommand(capability.manifest.id, provider.id)}
            tone="light"
            size="sm"
            className="mt-2"
          />
          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            Library · npm package
          </p>
          <CopyCommand
            command={libraryInstallCommand(capability.manifest.id, provider.id)}
            tone="light"
            size="sm"
            className="mt-2"
          />
          <ul className="mt-4 space-y-2 text-[12.5px] leading-relaxed text-muted">
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
              {provider.selfHosted
                ? 'Can run against a local or self-managed service.'
                : 'Uses the vendor’s managed HTTP API.'}
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
              {provider.envExample
                ? 'Ships a .env.example, so the CLI copies it to .env during scaffolding.'
                : 'No .env.example ships; create .env yourself for a scaffold, or set the variables in your runtime.'}
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
              Scaffolded source is editable and committable. The npm package exports the same
              createEmailService or createStorageService factory and loadConfig for in-process use.
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
              In library mode, loadConfig() reads process.env; load .env with your runtime or pass a
              config object directly.
            </li>
          </ul>
        </div>
      </div>
    </article>
  )
}

function CapabilitySection({ capability, index }: { capability: CapabilityEntry; index: number }) {
  const { manifest, providers } = capability
  const contracts = manifest.contracts ?? []
  const exports = manifest.exports ?? []
  const integration = INTEGRATION[manifest.id] ?? 'See the provider documentation'

  return (
    <section
      id={`capability-${manifest.id}`}
      className="min-w-0 scroll-mt-24 border-t border-rule pt-12 first:border-t-0 first:pt-0"
    >
      <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_auto] lg:items-start">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {String(index + 1).padStart(2, '0')} · {manifest.id} · v{manifest.version}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="break-words font-display text-4xl font-bold tracking-[-0.035em]">
              {manifest.name}
            </h2>
            <StatusBadge status={manifest.status} />
          </div>
          <p className="mt-3 max-w-2xl break-words text-[14.5px] leading-relaxed text-muted">
            {manifest.description}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-ink px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-paper">
              {integration}
            </span>
            {(manifest.tags ?? []).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-rule px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:w-[420px] lg:max-w-full">
          <div className="min-w-0 rounded-lg border border-rule bg-paper-2 p-4">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
              Contracts
            </p>
            <ul className="mt-2 space-y-1.5">
              {contracts.map((contract) => (
                <li key={`${contract.type}-${contract.path}`}>
                  <a
                    href={githubContract(manifest.id, contract.path)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink transition-colors hover:text-muted"
                  >
                    {contract.type} <ArrowUpRight className="h-2.5 w-2.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 rounded-lg border border-rule bg-paper-2 p-4">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">Exports</p>
            <p className="mt-2 break-words font-mono text-[11px] leading-relaxed text-ink">
              {exports.map((entry) => entry.name).join(', ')}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 grid min-w-0 gap-4">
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
        <div className="page-shell py-12 md:py-16">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted"
          >
            <Link to="/" className="transition-colors hover:text-ink">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink">Registry</span>
          </nav>

          <div className="mt-5 grid min-w-0 gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
            <div className="min-w-0">
              <p className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
                Registry
              </p>
              <h1 className="mt-4 max-w-2xl font-display text-4xl font-bold leading-[0.98] tracking-[-0.04em] md:text-6xl">
                The registry behind the CLI and the npm packages.
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
                Every capability, provider, export, and environment variable on this page is
                generated from the repository manifests at build time. Each provider ships two ways:
                scaffolded TypeScript source via backkit, or the same implementation as an
                in-process npm package.
              </p>
            </div>

            <div className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-4 lg:grid-cols-2">
              {[
                { label: 'Capabilities', value: String(capabilityEntries.length) },
                { label: 'Providers', value: String(providerCount) },
                { label: 'License', value: 'Apache-2.0' },
                { label: 'Status', value: statuses.join(', ') || '—' },
              ].map((stat) => (
                <div key={stat.label} className="min-w-0 bg-paper px-4 py-4">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
                    {stat.label}
                  </p>
                  <p className="mt-1 break-words font-display text-base font-semibold leading-tight tracking-[-0.01em] sm:text-lg">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                Scaffold · list the registry
              </p>
              <CopyCommand
                command="npx @plughub_/backkit list"
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                Library · install a provider package
              </p>
              <CopyCommand
                command="npm install @plughub_/provider-email-resend"
                tone="light"
                size="sm"
                className="mt-1.5"
              />
            </div>
          </div>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.11em] text-muted">
            {statuses.includes('experimental')
              ? 'Experimental contracts can change between minor versions. Published packages share that status.'
              : 'Contracts are considered stable.'}
          </p>

          <div className="mt-8 flex flex-wrap gap-2">
            {capabilityEntries.map((entry) => (
              <a
                key={entry.manifest.id}
                href={`#capability-${entry.manifest.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-rule bg-paper-2 px-3 py-1.5 text-[12px] transition-colors hover:border-ink"
              >
                <Boxes className="h-3.5 w-3.5 text-muted" />
                {entry.manifest.name}
                <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
                  {entry.providers.length} {entry.providers.length === 1 ? 'provider' : 'providers'}
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="page-shell space-y-14 py-12 md:py-16">
        {capabilityEntries.map((capability, index) => (
          <CapabilitySection key={capability.manifest.id} capability={capability} index={index} />
        ))}

        <section className="min-w-0 rounded-xl border border-ink bg-ink p-6 text-paper md:p-8">
          <div className="grid min-w-0 gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                Missing a provider?
              </p>
              <h2 className="mt-2 break-words font-display text-2xl font-semibold tracking-[-0.02em]">
                The registry grows through proposals, not press releases.
              </h2>
              <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-paper/60">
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
                className="inline-flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:bg-paper"
              >
                Propose one <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <Link
                to="/docs/registry"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-paper transition-colors hover:border-accent hover:text-accent"
              >
                Registry guide
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
