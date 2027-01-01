import snapshot from 'virtual:plughub-registry'
import type {
  CapabilityEntry,
  ManifestStatus,
  PackageRef,
  RegistryProvider,
  RegistrySnapshot,
} from './registry-types'

const data = snapshot as RegistrySnapshot

export const capabilityEntries: CapabilityEntry[] = data.capabilities

export const capabilityCount = capabilityEntries.length

export const providerCount = capabilityEntries.reduce(
  (total, capability) => total + capability.providers.length,
  0,
)

function findProvider(capabilityId: string, providerId: string): RegistryProvider | undefined {
  return capabilityEntries
    .find((capability) => capability.manifest.id === capabilityId)
    ?.providers.find((provider) => provider.id === providerId)
}

export function installCommand(
  capabilityId: string,
  providerId?: string,
  options: { http?: boolean } = {},
): string {
  const providerFlag = providerId ? ` --provider ${providerId}` : ''
  const httpFlag = options.http ? ' --http' : ''
  return `npx @plughub_/backkit add ${capabilityId}${providerFlag}${httpFlag}`
}

export function libraryInstallPackages(capabilityId: string, providerId: string): string[] {
  const provider = findProvider(capabilityId, providerId)
  const refs: string[] = []
  if (provider?.packages?.canonical) refs.push(provider.packages.canonical.name)
  if (provider?.packages?.provider) refs.push(provider.packages.provider.name)
  if (refs.length > 0) return refs
  return [`@plughub_/provider-${capabilityId}-${providerId}`]
}

export function libraryInstallCommand(capabilityId: string, providerId: string): string {
  return `npm install ${libraryInstallPackages(capabilityId, providerId).join(' ')}`
}

export function capabilityPackageRefs(capabilityId: string): PackageRef[] {
  const capability = capabilityEntries.find((entry) => entry.manifest.id === capabilityId)
  const packages = capability?.manifest.packages
  if (!packages) return []
  return [
    packages.canonical,
    ...(packages.integrations ?? []).map((integration) => integration.package),
    ...(packages.integrations ?? []).flatMap((integration) => integration.hostDependencies ?? []),
  ]
}

export function httpIntegrationFor(capabilityId: string) {
  const capability = capabilityEntries.find((entry) => entry.manifest.id === capabilityId)
  return capability?.manifest.packages?.integrations?.find(
    (integration) => integration.mode === 'http',
  )
}

export function hasHttpIntegration(capabilityId: string): boolean {
  return Boolean(httpIntegrationFor(capabilityId))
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

/** How optional Backkit glue runs for a capability. */
export function backkitRunsAs(capabilityId: string): string {
  return capabilityId === 'email'
    ? 'optional glue, in-process default'
    : 'legacy source copy, in-process only'
}

/** Service factory exported by the provider package for in-process use. */
export function libraryFactoryName(capabilityId: string): string | undefined {
  const factories: Record<string, string> = {
    email: 'createEmailService',
    storage: 'createStorageService',
  }
  return factories[capabilityId]
}
