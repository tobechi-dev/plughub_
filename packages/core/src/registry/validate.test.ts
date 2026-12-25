import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { validateManifest } from '../manifest/validate.js'

const REGISTRY_ROOT = join(__dirname, '../../../../registry')

function readYaml(path: string): unknown {
  return parse(readFileSync(path, 'utf8'))
}

describe('registry/email', () => {
  const dir = join(REGISTRY_ROOT, 'email')

  it('capability.yaml validates against the schema', () => {
    const result = validateManifest(readYaml(join(dir, 'capability.yaml')))
    expect(result.ok).toBe(true)
  })

  it('openapi.yaml declares the expected operations', () => {
    const spec = readYaml(join(dir, 'openapi.yaml')) as Record<string, unknown>
    expect(spec.openapi).toMatch(/^3\.1/)
    const paths = spec.paths as Record<string, unknown>
    expect(paths['/emails']).toBeDefined()
    expect(paths['/emails/{id}']).toBeDefined()
    expect(paths['/health']).toBeDefined()
  })

  it('openapi.yaml documents only implemented response codes and status limitations', () => {
    const spec = readYaml(join(dir, 'openapi.yaml')) as {
      info: { description: string }
      paths: Record<
        string,
        {
          post?: { responses?: Record<string, unknown> }
          get?: { responses?: Record<string, unknown> }
        }
      >
    }
    expect(Object.keys(spec.paths['/emails']?.post?.responses ?? {}).sort()).toEqual([
      '202',
      '400',
      '408',
      '500',
      '502',
      '504',
    ])
    expect(spec.paths['/emails']?.post?.responses).not.toHaveProperty('422')
    expect(Object.keys(spec.paths['/emails/{id}']?.get?.responses ?? {}).sort()).toEqual([
      '200',
      '404',
      '500',
    ])
    expect(Object.keys(spec.paths['/health']?.get?.responses ?? {})).toEqual(['200'])
    expect(spec.info.description).toMatch(/send-only status tracking/i)
    expect(spec.info.description).toMatch(/process-local/i)
  })

  it('asyncapi.yaml declares the required events', () => {
    const spec = readYaml(join(dir, 'asyncapi.yaml')) as Record<string, unknown>
    expect(spec.asyncapi).toMatch(/^2\./)
    const channels = spec.channels as Record<string, unknown>
    expect(channels['email.sent']).toBeDefined()
    expect(channels['email.delivered']).toBeDefined()
    expect(channels['email.bounced']).toBeDefined()
    expect(channels['email.complained']).toBeDefined()
  })

  it('asyncapi.yaml marks events as future and non-normative', () => {
    const spec = readYaml(join(dir, 'asyncapi.yaml')) as {
      info: { description: string }
    }
    expect(spec.info.description).toMatch(/non-normative/i)
    expect(spec.info.description).toMatch(/do not emit/i)
  })

  it('schemas.yaml exposes every schema referenced by the specs', () => {
    const schemas = readYaml(join(dir, 'schemas.yaml')) as { $defs: Record<string, unknown> }
    const defs = schemas.$defs
    for (const name of [
      'EmailAddress',
      'Attachment',
      'SendEmailInput',
      'SendEmailResult',
      'EmailRecord',
      'EmailEvent',
      'Error',
    ]) {
      expect(defs[name]).toBeDefined()
    }
    expect((defs.EmailStatus as { description?: string }).description).toMatch(
      /only produce `sent`/i,
    )
    expect((defs.EmailEvent as { description?: string }).description).toMatch(/do not emit/i)
    expect((defs.EmailRecord as { allOf?: unknown[] }).allOf).toBeDefined()
  })

  it('capability and provider docs agree on status, store, and event limitations', () => {
    const readme = readFileSync(join(dir, 'README.md'), 'utf8')
    expect(readme).not.toMatch(/within 5 seconds/i)
    expect(readme).toMatch(/No provider emits events yet/i)
    expect(readme).toMatch(/injectable `EmailStore`/i)
    expect(readme).toMatch(/1000 records/i)
    expect(readme).toMatch(/24-hour TTL/i)
    expect(readme).toMatch(/process-local/i)
    expect(readme).toMatch(/no `422` response/i)

    const concepts = readFileSync(join(REGISTRY_ROOT, '../docs/concepts.md'), 'utf8')
    expect(concepts).toMatch(/not-yet-implemented delivery events/i)
    expect(concepts).toMatch(/record only `sent`/i)
    expect(concepts).toMatch(/1000 records/i)
    expect(concepts).not.toMatch(/within 5 seconds/i)

    for (const provider of ['resend', 'smtp']) {
      const providerReadme = readFileSync(join(dir, 'providers', provider, 'README.md'), 'utf8')
      expect(providerReadme).toMatch(/Status records and stores/i)
      expect(providerReadme).toMatch(/only after .* accepts the message/i)
      expect(providerReadme).toMatch(/process-local/i)
      expect(providerReadme).not.toMatch(/within 5 seconds/i)
    }
  })
})
