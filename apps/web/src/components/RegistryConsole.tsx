import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import {
  backkitRunsAs,
  capabilityCount,
  capabilityEntries,
  hasHttpIntegration,
  httpIntegrationFor,
  installCommand,
  libraryFactoryName,
  libraryInstallCommand,
  providerCount,
  providerMode,
} from '../lib/registry'
import type { CapabilityEntry, RegistryProvider } from '../lib/registry-types'
import { Link } from '../lib/router'
import { CopyCommand } from './CopyCommand'
import { StatusBadge } from './StatusBadge'

type Mode = 'packages' | 'backkit'

const MODES: { id: Mode; label: string; description: string }[] = [
  {
    id: 'packages',
    label: 'Packages',
    description: 'Install the canonical runtime and provider packages and import them in-process.',
  },
  {
    id: 'backkit',
    label: 'Backkit glue',
    description:
      'Optional project glue. Email defaults to in-process; --http opts into an app-owned server. Storage keeps its legacy source-copy scaffold.',
  },
]

export function commandFor(
  mode: Mode,
  capability: CapabilityEntry,
  provider: RegistryProvider | undefined,
): string | undefined {
  if (!provider) return undefined
  if (mode === 'backkit') {
    return installCommand(
      capability.manifest.id,
      capability.providers.length > 1 ? provider.id : undefined,
    )
  }
  return libraryInstallCommand(capability.manifest.id, provider.id)
}

export function RegistryConsole() {
  const [mode, setMode] = useState<Mode>('packages')
  const [selectedProviders, setSelectedProviders] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      capabilityEntries.map((capability) => [
        capability.manifest.id,
        capability.providers[0]?.id ?? '',
      ]),
    ),
  )

  const modeInfo = MODES.find((option) => option.id === mode) ?? MODES[0]

  return (
    <aside
      aria-label="Registry quick start"
      className="surface-dark min-w-0 rounded-[8px] border border-white/12 bg-ink text-code-text"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/12 px-4 py-3 sm:px-5">
        <p className="font-mono text-xs text-code-muted">Registry index</p>
        <Link
          to="/registry"
          className="inline-flex min-h-9 items-center gap-1.5 font-mono text-xs text-signal-bright underline-offset-4 hover:underline"
        >
          Full registry <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="border-b border-white/12 px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <fieldset
            aria-label="Install path"
            className="m-0 inline-flex w-full min-w-0 rounded-[4px] border border-white/20 bg-ink-2 p-1 sm:w-auto"
          >
            {MODES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={mode === option.id}
                onClick={() => setMode(option.id)}
                className={cn(
                  'min-h-10 flex-1 rounded-[3px] px-3.5 text-sm font-medium transition-colors sm:flex-none',
                  mode === option.id ? 'bg-signal text-ink' : 'text-code-text hover:bg-white/5',
                )}
              >
                {option.label}
              </button>
            ))}
          </fieldset>
          <p className="text-sm leading-snug text-code-muted sm:max-w-[17rem] sm:text-right">
            {modeInfo.description}
          </p>
        </div>
      </div>

      <div className="divide-y divide-white/12">
        {capabilityEntries.map((capability) => {
          const { manifest, providers } = capability
          const selected =
            providers.find((provider) => provider.id === selectedProviders[manifest.id]) ??
            providers[0]
          const command = commandFor(mode, capability, selected)
          const httpCommand =
            mode === 'backkit' && selected && hasHttpIntegration(manifest.id)
              ? installCommand(manifest.id, selected.id, { http: true })
              : undefined
          const envCount = Object.keys(selected?.config ?? {}).length
          const factory = libraryFactoryName(manifest.id)
          const httpPackage = httpIntegrationFor(manifest.id)?.package.name
          const providerPackage = selected?.packages?.provider.name
          const canonicalPackage =
            selected?.packages?.canonical?.name ?? manifest.packages?.canonical.name

          return (
            <div key={manifest.id} className="px-4 py-5 sm:px-5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <p className="display-3 text-paper">{manifest.name}</p>
                <code className="font-mono text-xs text-code-muted">{manifest.id}</code>
                <StatusBadge status={manifest.status} tone="dark" />
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-code-muted">
                {manifest.description}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                {providers.length > 1 ? (
                  <fieldset
                    aria-label={`${manifest.name} provider`}
                    className="m-0 flex min-w-0 flex-wrap gap-1.5 p-0"
                  >
                    {providers.map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        aria-pressed={selected?.id === provider.id}
                        onClick={() =>
                          setSelectedProviders((current) => ({
                            ...current,
                            [manifest.id]: provider.id,
                          }))
                        }
                        className={cn(
                          'min-h-10 rounded-[4px] border px-3 text-sm font-medium transition-colors',
                          selected?.id === provider.id
                            ? 'border-signal-bright bg-signal text-ink'
                            : 'border-white/25 text-code-text hover:border-signal-bright',
                        )}
                      >
                        {provider.name}
                      </button>
                    ))}
                  </fieldset>
                ) : (
                  selected && (
                    <span className="inline-flex min-h-9 items-center rounded-[4px] border border-white/25 px-3 text-sm font-medium text-code-text">
                      {selected.name}
                    </span>
                  )
                )}
                {selected && (
                  <span className="font-mono text-xs text-code-muted">
                    {providerMode(selected)}, v{selected.version}, {envCount}{' '}
                    {envCount === 1 ? 'env var' : 'env vars'}
                  </span>
                )}
              </div>

              {command && (
                <div className="mt-3.5 space-y-2">
                  <CopyCommand
                    key={command}
                    command={command}
                    tone="dark"
                    size="sm"
                    className="mt-0"
                  />
                  {httpCommand && (
                    <div>
                      <p className="mb-1 font-mono text-xs text-code-muted">
                        Optional HTTP opt-in · app-owned server
                      </p>
                      <CopyCommand key={httpCommand} command={httpCommand} tone="dark" size="sm" />
                    </div>
                  )}
                </div>
              )}

              {selected && (
                <div className="mt-3 flex flex-col gap-1.5 text-xs text-code-muted sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <p>
                    {mode === 'backkit'
                      ? `./backend/${manifest.id}/ · ${backkitRunsAs(manifest.id)}${selected.envExample ? (manifest.id === 'email' ? ' · .env generated (mode 0600)' : ' · .env copied from .env.example') : ''}`
                      : `Import ${factory ?? 'the service factory'} and loadConfig from ${providerPackage ?? `@plughub_/provider-${manifest.id}-${selected.id}`}.${canonicalPackage ? ` Shared runtime: ${canonicalPackage}.` : ''}${httpPackage ? ` Optional HTTP: ${httpPackage}.` : ''}`}
                  </p>
                  <Link
                    to={`/registry#provider-${manifest.id}-${selected.id}`}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 font-mono text-code-text underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-signal-bright"
                  >
                    Env vars and contracts
                  </Link>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-white/12 px-4 py-3 font-mono text-xs text-code-muted sm:px-5">
        <span>{capabilityCount} capabilities</span>
        <span>{providerCount} providers</span>
        <span>Apache-2.0</span>
        <span>SEC-02 open for HTTP</span>
        <span className="sm:ml-auto">Read from registry/*.yaml at build</span>
      </div>
    </aside>
  )
}
