import type { Dirent } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type CapabilityManifest, type ProviderManifest, parseManifestFile } from '@plughub_/core'
import { CliError } from './errors.js'

export interface CapabilitySummary {
  manifest: CapabilityManifest
  providers: ProviderManifest[]
}

export interface LoadCapabilitiesOptions {
  warn?: (message: string) => void
}

/**
 * Locate the registry root.
 *
 * Resolution order:
 *   1. BACKKIT_REGISTRY env var — used for tests and dev overrides. An invalid
 *      override fails loudly instead of falling back.
 *   2. Walk up from `startDir`, looking for a `registry/` directory
 *      that contains at least one capability manifest.
 *   3. The registry bundled inside the installed CLI.
 */
export async function findRegistryRoot(startDir: string = process.cwd()): Promise<string | null> {
  // 1. Check env var
  const fromEnv = process.env.BACKKIT_REGISTRY
  if (fromEnv) {
    const resolved = resolve(fromEnv)
    if (await isRegistryDir(resolved)) return resolved
    throw new CliError(
      'INVALID_REGISTRY',
      `BACKKIT_REGISTRY is not a valid registry: ${resolved}`,
      {
        hint: 'Set BACKKIT_REGISTRY to a directory containing at least one <capability>/capability.yaml file, or unset it.',
      },
    )
  }

  // 2. Walk up from current directory (for monorepo dev)
  let current = resolve(startDir)
  while (true) {
    const candidate = join(current, 'registry')
    if (await isRegistryDir(candidate)) return candidate

    const parent = dirname(current)
    if (parent === current) break // Reached filesystem root
    current = parent
  }

  // 3. Fall back to bundled registry (for NPM package usage)
  const currentFilePath = fileURLToPath(import.meta.url)
  const currentDir = dirname(currentFilePath)

  // In the built package, this file is at dist/lib/registry.js
  // The bundled registry is at dist/registry, so we only go up 1 level.
  const bundledRegistry = join(currentDir, '..', 'registry')

  if (await isRegistryDir(bundledRegistry)) {
    return bundledRegistry
  }

  return null
}

async function isRegistryDir(dir: string): Promise<boolean> {
  try {
    const s = await stat(dir)
    if (!s.isDirectory()) return false
  } catch {
    return false
  }

  let entries: Dirent[]
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return false
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    try {
      await stat(join(dir, entry.name, 'capability.yaml'))
      return true
    } catch {
      // keep looking
    }
  }

  return false
}

export async function loadCapabilities(
  registryRoot: string,
  options: LoadCapabilitiesOptions = {},
): Promise<CapabilitySummary[]> {
  const warn =
    options.warn ??
    ((message: string) => {
      process.stderr.write(message)
    })

  let entries: Dirent[]
  try {
    entries = await readdir(registryRoot, { withFileTypes: true })
  } catch {
    return []
  }

  const summaries: CapabilitySummary[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const capabilityDir = join(registryRoot, entry.name)
    const capabilityPath = join(capabilityDir, 'capability.yaml')

    const result = await parseManifestFile(capabilityPath)
    if (!result.ok) {
      warn(
        `warning: skipping ${capabilityPath}: ${result.issues.map((i) => i.message).join('; ')}\n`,
      )
      continue
    }
    if (result.manifest.kind !== 'capability') continue

    const providers = await loadProviders(capabilityDir, warn)
    summaries.push({ manifest: result.manifest, providers })
  }

  summaries.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
  return summaries
}

async function loadProviders(
  capabilityDir: string,
  warn: (message: string) => void,
): Promise<ProviderManifest[]> {
  const providersDir = join(capabilityDir, 'providers')

  let entries: Dirent[]
  try {
    entries = await readdir(providersDir, { withFileTypes: true })
  } catch {
    return []
  }

  const providers: ProviderManifest[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const providerPath = join(providersDir, entry.name, 'provider.yaml')

    const result = await parseManifestFile(providerPath)
    if (!result.ok) {
      warn(`warning: skipping ${providerPath}: ${result.issues.map((i) => i.message).join('; ')}\n`)
      continue
    }
    if (result.manifest.kind !== 'provider') continue

    providers.push(result.manifest)
  }

  providers.sort((a, b) => a.id.localeCompare(b.id))
  return providers
}
