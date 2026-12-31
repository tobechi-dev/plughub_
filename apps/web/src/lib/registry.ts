import snapshot from 'virtual:plughub-registry'
import type { CapabilityEntry, ManifestStatus, RegistrySnapshot } from './registry-types'

const data = snapshot as RegistrySnapshot

export const capabilityEntries: CapabilityEntry[] = data.capabilities

export const capabilityCount = capabilityEntries.length

export const providerCount = capabilityEntries.reduce(
  (total, capability) => total + capability.providers.length,
  0,
)

export function installCommand(capabilityId: string, providerId?: string): string {
  const providerFlag = providerId ? ` --provider ${providerId}` : ''
  return `npx @plughub_/backkit add ${capabilityId}${providerFlag}`
}

export function libraryInstallCommand(capabilityId: string, providerId: string): string {
  return `npm install @plughub_/provider-${capabilityId}-${providerId}`
}

export function statusLabel(status: ManifestStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

export function providerMode(provider: { selfHosted: boolean; managed: boolean }): string {
  if (provider.selfHosted && provider.managed) return 'Self-hosted or managed'
  if (provider.selfHosted) return 'Self-hosted'
  if (provider.managed) return 'Managed'
  return 'Local'
}

/** How a scaffolded capability can run, from the documented delivery modes. */
export function scaffoldRunsAs(capabilityId: string): string {
  return capabilityId === 'email' ? 'HTTP service or in-process import' : 'In-process only'
}

/** Service factory exported by the provider package for in-process use. */
export function libraryFactoryName(capabilityId: string): string | undefined {
  const factories: Record<string, string> = {
    email: 'createEmailService',
    storage: 'createStorageService',
  }
  return factories[capabilityId]
}
