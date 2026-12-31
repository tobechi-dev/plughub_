import { describe, expect, it } from 'vitest'
import { CapabilityManifestSchema, ProviderManifestSchema } from './schema.js'

describe('CapabilityManifestSchema', () => {
  const valid = {
    schemaVersion: '1',
    kind: 'capability',
    id: 'email',
    version: '0.1.0',
    name: 'Email',
    description: 'Send transactional emails',
    status: 'experimental',
    contracts: [{ type: 'openapi', path: './openapi.yaml' }],
    exports: [{ name: 'sendEmail', description: 'Send a single email' }],
  }

  it('accepts a valid capability manifest', () => {
    const result = CapabilityManifestSchema.safeParse(valid)
    expect(result.success).toBe(true)
  })

  it('rejects a non-kebab id', () => {
    const result = CapabilityManifestSchema.safeParse({ ...valid, id: 'Email' })
    expect(result.success).toBe(false)
  })

  it('rejects an empty contracts list', () => {
    const result = CapabilityManifestSchema.safeParse({ ...valid, contracts: [] })
    expect(result.success).toBe(false)
  })

  it('defaults tags to an empty array', () => {
    const result = CapabilityManifestSchema.parse(valid)
    expect(result.tags).toEqual([])
  })
})

describe('ProviderManifestSchema', () => {
  const valid = {
    schemaVersion: '1',
    kind: 'provider',
    id: 'smtp',
    capability: 'email',
    version: '0.1.0',
    name: 'SMTP',
    description: 'Send emails through any SMTP server',
    status: 'experimental',
    selfHosted: true,
    managed: false,
    language: 'typescript',
  }

  it('accepts a valid provider manifest', () => {
    const result = ProviderManifestSchema.safeParse(valid)
    expect(result.success).toBe(true)
  })

  it('rejects an unknown language', () => {
    const result = ProviderManifestSchema.safeParse({ ...valid, language: 'ruby' })
    expect(result.success).toBe(false)
  })

  it('defaults config to an empty object', () => {
    const result = ProviderManifestSchema.parse(valid)
    expect(result.config).toEqual({})
  })

  it('accepts optional package compatibility metadata', () => {
    const result = ProviderManifestSchema.safeParse({
      ...valid,
      packages: {
        provider: { name: '@plughub_/provider-email-smtp', range: '^0.3.0' },
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
      },
    })
    expect(result.success).toBe(true)
  })

  it.each([
    [
      'provider name outside the @plughub_/ scope',
      {
        provider: { name: 'other', range: '^0.3.0' },
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
      },
    ],
    [
      'malformed provider range',
      {
        provider: { name: '@plughub_/provider-email-smtp', range: 'not a range' },
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
      },
    ],
    [
      'missing canonical package',
      { provider: { name: '@plughub_/provider-email-smtp', range: '^0.3.0' } },
    ],
  ])('rejects provider package metadata with %s', (_name, packages) => {
    expect(ProviderManifestSchema.safeParse({ ...valid, packages }).success).toBe(false)
  })
})

describe('capability package metadata', () => {
  const validCapability = {
    schemaVersion: '1',
    kind: 'capability',
    id: 'email',
    version: '0.1.0',
    name: 'Email',
    description: 'Send transactional emails',
    status: 'experimental',
    contracts: [{ type: 'openapi', path: './openapi.yaml' }],
    exports: [{ name: 'sendEmail', description: 'Send a single email' }],
  }

  const validPackages = {
    canonical: { name: '@plughub_/email', range: '^0.1.0' },
    integrations: [
      {
        id: 'hono',
        mode: 'http',
        package: { name: '@plughub_/email-hono', range: '^0.1.0' },
        optional: true,
        hostDependencies: [
          { name: 'hono', range: '^5.0.3' },
          { name: '@hono/node-server', range: '^2.1.12' },
        ],
      },
    ],
  }

  it('accepts optional package and integration metadata', () => {
    const result = CapabilityManifestSchema.parse({
      ...validCapability,
      packages: validPackages,
    })
    expect(result.packages).toEqual(validPackages)
  })

  it('defaults integration optional and hostDependencies fields', () => {
    const result = CapabilityManifestSchema.parse({
      ...validCapability,
      packages: {
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
        integrations: [
          {
            id: 'hono',
            mode: 'http',
            package: { name: '@plughub_/email-hono', range: '^0.1.0' },
          },
        ],
      },
    })
    expect(result.packages?.integrations[0]).toEqual({
      id: 'hono',
      mode: 'http',
      package: { name: '@plughub_/email-hono', range: '^0.1.0' },
      optional: true,
      hostDependencies: [],
    })
  })

  it.each([
    [
      'an invalid canonical package name',
      { ...validPackages, canonical: { name: '@other/email', range: '^0.1.0' } },
    ],
    [
      'a malformed canonical range',
      { ...validPackages, canonical: { name: '@plughub_/email', range: '^nope' } },
    ],
    [
      'an unknown integration mode',
      { ...validPackages, integrations: [{ ...validPackages.integrations[0], mode: 'grpc' }] },
    ],
    [
      'an invalid integration id',
      { ...validPackages, integrations: [{ ...validPackages.integrations[0], id: 'Hono' }] },
    ],
    [
      'an invalid integration package name',
      {
        ...validPackages,
        integrations: [
          { ...validPackages.integrations[0], package: { name: 'email-hono', range: '^0.1.0' } },
        ],
      },
    ],
    [
      'an invalid host dependency name',
      {
        ...validPackages,
        integrations: [
          {
            ...validPackages.integrations[0],
            hostDependencies: [{ name: 'Hono', range: '^5.0.3' }],
          },
        ],
      },
    ],
    ['an unknown metadata field', { ...validPackages, copyFallback: true }],
    [
      'duplicate integration ids',
      {
        ...validPackages,
        integrations: [
          validPackages.integrations[0],
          {
            ...validPackages.integrations[0],
            package: { name: '@plughub_/email-hono-alt', range: '^0.1.0' },
          },
        ],
      },
    ],
    [
      'duplicate host dependencies',
      {
        ...validPackages,
        integrations: [
          {
            ...validPackages.integrations[0],
            hostDependencies: [
              { name: 'hono', range: '^5.0.3' },
              { name: 'hono', range: '^5.0.4' },
            ],
          },
        ],
      },
    ],
  ])('rejects capability package metadata with %s', (_name, packages) => {
    expect(CapabilityManifestSchema.safeParse({ ...validCapability, packages }).success).toBe(false)
  })
})
