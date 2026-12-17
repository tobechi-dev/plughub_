export type ManifestStatus = 'experimental' | 'beta' | 'stable'

export interface ConfigField {
  type: 'string' | 'number' | 'boolean' | 'enum'
  required?: boolean
  description?: string
  default?: string | number | boolean
  secret?: boolean
  values?: string[]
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
  /** True when the provider directory ships a `.env.example` the CLI can copy. */
  envExample?: boolean
  deploy?: {
    type: 'docker' | 'process' | 'none'
    compose?: string
    notes?: string
  }
  contractTest?: string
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
}

export interface CapabilityEntry {
  manifest: RegistryCapability
  providers: RegistryProvider[]
}

export interface RegistrySnapshot {
  capabilities: CapabilityEntry[]
}
