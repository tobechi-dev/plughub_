import semver from 'semver'
import { z } from 'zod'

// --- Primitives ---

const IdSchema = z
  .string()
  .min(1)
  .regex(
    /^[a-z][a-z0-9-]*$/,
    'Must be lowercase, start with a letter, and contain only letters, digits, and hyphens',
  )

const SemverSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[\w.]+)?$/, 'Must be a valid semver version')

const StatusSchema = z.enum(['experimental', 'beta', 'stable'])

const PackageNameSchema = z
  .string()
  .min(1)
  .max(214)
  .regex(/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/, 'Must be a valid npm package name')

const PlughubPackageNameSchema = z
  .string()
  .min(1)
  .max(214)
  .regex(/^@plughub_\/[a-z0-9][a-z0-9-]*$/, 'Must be a @plughub_/ package name')

const SemverRangeSchema = z
  .string()
  .trim()
  .min(1, 'Range is required')
  .max(256, 'Range is too long')
  .refine((value) => semver.validRange(value) !== null, 'Must be a valid semver range')

const PackageRefSchema = z
  .object({
    name: PackageNameSchema,
    range: SemverRangeSchema,
  })
  .strict()

const PlughubPackageRefSchema = z
  .object({
    name: PlughubPackageNameSchema,
    range: SemverRangeSchema,
  })
  .strict()

export const IntegrationSchema = z
  .object({
    id: IdSchema,
    mode: z.enum(['http']),
    package: PlughubPackageRefSchema,
    optional: z.boolean().default(true),
    hostDependencies: z.array(PackageRefSchema).default([]),
  })
  .strict()
  .superRefine((integration, ctx) => {
    const seen = new Set<string>()
    integration.hostDependencies.forEach((dependency, index) => {
      if (seen.has(dependency.name)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hostDependencies', index, 'name'],
          message: `Duplicate host dependency ${dependency.name}`,
        })
      }
      seen.add(dependency.name)
    })
  })

export const CapabilityPackagesSchema = z
  .object({
    canonical: PlughubPackageRefSchema,
    integrations: z.array(IntegrationSchema).default([]),
  })
  .strict()
  .superRefine((packages, ctx) => {
    const seen = new Set<string>()
    packages.integrations.forEach((integration, index) => {
      if (seen.has(integration.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['integrations', index, 'id'],
          message: `Duplicate integration id ${integration.id}`,
        })
      }
      seen.add(integration.id)
    })
  })

export const ProviderPackagesSchema = z
  .object({
    provider: PlughubPackageRefSchema,
    canonical: PlughubPackageRefSchema,
  })
  .strict()

// --- Capability ---

const ContractRefSchema = z.object({
  type: z.enum(['openapi', 'asyncapi', 'json-schema']),
  path: z.string().min(1),
})

const ExportSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  signature: z.string().optional(),
})

export const CapabilityManifestSchema = z.object({
  schemaVersion: z.literal('1'),
  kind: z.literal('capability'),
  id: IdSchema,
  version: SemverSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  status: StatusSchema,
  contracts: z.array(ContractRefSchema).min(1),
  exports: z.array(ExportSchema).min(1),
  tags: z.array(z.string()).default([]),
  packages: CapabilityPackagesSchema.optional(),
})

// --- Provider ---

const ConfigFieldSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('string'),
    required: z.boolean().default(true),
    description: z.string().min(1),
    default: z.string().optional(),
    secret: z.boolean().default(false),
  }),
  z.object({
    type: z.literal('number'),
    required: z.boolean().default(true),
    description: z.string().min(1),
    default: z.number().optional(),
  }),
  z.object({
    type: z.literal('boolean'),
    required: z.boolean().default(true),
    description: z.string().min(1),
    default: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('enum'),
    required: z.boolean().default(true),
    description: z.string().min(1),
    values: z.array(z.string()).min(1),
    default: z.string().optional(),
  }),
])

const DeploySchema = z.object({
  type: z.enum(['docker', 'process', 'none']),
  compose: z.string().optional(),
  notes: z.string().optional(),
})

export const ProviderManifestSchema = z.object({
  schemaVersion: z.literal('1'),
  kind: z.literal('provider'),
  id: IdSchema,
  capability: IdSchema,
  version: SemverSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  status: StatusSchema,
  selfHosted: z.boolean(),
  managed: z.boolean(),
  language: z.enum(['typescript', 'javascript', 'go', 'python', 'rust']),
  config: z.record(z.string(), ConfigFieldSchema).default({}),
  deploy: DeploySchema.optional(),
  contractTest: z.string().optional(),
  packages: ProviderPackagesSchema.optional(),
})

// --- Union ---

export const ManifestSchema = z.discriminatedUnion('kind', [
  CapabilityManifestSchema,
  ProviderManifestSchema,
])

export type CapabilityManifest = z.infer<typeof CapabilityManifestSchema>
export type ProviderManifest = z.infer<typeof ProviderManifestSchema>
export type Manifest = z.infer<typeof ManifestSchema>
export type ConfigField = z.infer<typeof ConfigFieldSchema>
export type ContractRef = z.infer<typeof ContractRefSchema>
export type ExportDef = z.infer<typeof ExportSchema>
export type PackageRef = z.infer<typeof PackageRefSchema>
export type Integration = z.infer<typeof IntegrationSchema>
export type CapabilityPackages = z.infer<typeof CapabilityPackagesSchema>
export type ProviderPackages = z.infer<typeof ProviderPackagesSchema>
