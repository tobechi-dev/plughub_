export type ManifestStatus = 'experimental' | 'beta' | 'stable'

export interface ConfigField {
  type: 'string' | 'number' | 'boolean' | 'enum'
  required?: boolean
  description?: string
  default?: string | number | boolean
  secret?: boolean
  values?: string[]
}

export interface PackageRef {
  name: string
  range: string
}

export interface Integration {
  id: string
  mode: 'http'
  package: PackageRef
  optional?: boolean
  hostDependencies?: PackageRef[]
}

export interface CapabilityPackages {
  canonical: PackageRef
  integrations?: Integration[]
}

export interface ProviderPackages {
  provider: PackageRef
  canonical?: PackageRef
}

export interface RegistryProvider {
  schemaVersion: string
  kind: 'provider'
  id: string
  capability: string
  version: string
  name: string
  description: string
  status: ManifestStatus
  selfHosted: boolean
  managed: boolean
  language: string
  config?: Record<string, ConfigField>
  /** True when the provider directory ships a `.env.example` the CLI can use. */
  envExample?: boolean
  deploy?: {
    type: 'docker' | 'process' | 'none'
    compose?: string
    notes?: string
  }
  contractTest?: string
  packages?: ProviderPackages
}

export interface CapabilityContract {
  type: 'openapi' | 'asyncapi' | 'json-schema'
  path: string
}

export interface CapabilityExport {
  name: string
  description: string
  signature?: string
}

export interface RegistryCapability {
  schemaVersion: string
  kind: 'capability'
  id: string
  version: string
  name: string
  description: string
  status: ManifestStatus
  contracts: CapabilityContract[]
  exports: CapabilityExport[]
  tags?: string[]
  packages?: CapabilityPackages
}

export interface CapabilityEntry {
  manifest: RegistryCapability
  providers: RegistryProvider[]
}

export interface RegistrySnapshot {
  capabilities: CapabilityEntry[]
}
