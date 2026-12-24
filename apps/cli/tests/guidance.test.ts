import type { CapabilityManifest, ProviderManifest } from '@plughub_/core'
import { describe, expect, it } from 'vitest'
import { formatSetupGuidance } from '../src/lib/guidance.js'
import type { CapabilitySummary } from '../src/lib/registry.js'

const capability: CapabilityManifest = {
  schemaVersion: '1',
  kind: 'capability',
  id: 'email',
  version: '0.1.0',
  name: 'Email',
  description: 'Send transactional emails.',
  status: 'experimental',
  contracts: [{ type: 'openapi', path: './openapi.yaml' }],
  exports: [{ name: 'sendEmail', description: 'Send an email.' }],
  tags: [],
}

const emailProvider: ProviderManifest = {
  schemaVersion: '1',
  kind: 'provider',
  id: 'resend',
  capability: 'email',
  version: '0.1.0',
  name: 'Resend',
  description: 'Send via Resend.',
  status: 'experimental',
  selfHosted: false,
  managed: true,
  language: 'typescript',
  config: {
    RESEND_API_KEY: {
      type: 'string',
      required: true,
      description: 'API key.',
      secret: true,
    },
  },
  deploy: { type: 'process' },
}

const storageCapability: CapabilityManifest = {
  ...capability,
  id: 'storage',
  name: 'Storage',
  description: 'Store files.',
}

const s3Provider: ProviderManifest = {
  ...emailProvider,
  id: 's3',
  capability: 'storage',
  name: 'S3',
  config: {
    S3_ENDPOINT: {
      type: 'string',
      required: true,
      description: 'Endpoint.',
    },
  },
  deploy: { type: 'none' },
}

const emailSummary: CapabilitySummary = { manifest: capability, providers: [emailProvider] }
const storageSummary: CapabilitySummary = {
  manifest: storageCapability,
  providers: [s3Provider],
}

describe('formatSetupGuidance', () => {
  it('prints install, env, and dev commands for a service provider', () => {
    const output = formatSetupGuidance({
      capability: emailSummary,
      provider: emailProvider,
      result: {
        targetDir: '/project/backend/email',
        filesCopied: [],
        dependencies: ['hono@^5.0.3'],
      },
      didInstall: false,
      packageManager: 'npm',
      cwd: '/project',
    })

    expect(output).toContain('Added email (resend) to ./backend/email')
    expect(output).toContain('cd ./backend/email && npm install')
    expect(output).toContain('Set required environment variables in ./backend/email/.env')
    expect(output).toContain('RESEND_API_KEY')
    expect(output).toContain('cd ./backend/email && npm run dev')
    expect(output).not.toContain('pnpm')
  })

  it('omits install and prints in-process usage for a library-only provider', () => {
    const output = formatSetupGuidance({
      capability: storageSummary,
      provider: s3Provider,
      result: {
        targetDir: '/project/backend/storage',
        filesCopied: [],
        dependencies: ['@aws-sdk/client-s3@^3.1190.0'],
      },
      didInstall: true,
      packageManager: 'pnpm',
      cwd: '/project',
    })

    expect(output).toContain('Added storage (s3) to ./backend/storage')
    expect(output).not.toContain('Install dependencies')
    expect(output).toContain('Set required environment variables in ./backend/storage/.env')
    expect(output).toContain("from './backend/storage/src/index.js'")
    expect(output).toContain('createStorageService(loadConfig())')
    expect(output).toContain('See ./backend/storage/README.md')
    expect(output).not.toContain('dev')
    expect(output).not.toContain('Start the provider')
  })

  it('uses package-manager-appropriate run commands', () => {
    const base = {
      capability: emailSummary,
      provider: emailProvider,
      result: {
        targetDir: '/project/backend/email',
        filesCopied: [],
        dependencies: ['hono@^5.0.3'],
      },
      didInstall: true,
      cwd: '/project',
    }

    expect(formatSetupGuidance({ ...base, packageManager: 'pnpm' })).toContain(
      'cd ./backend/email && pnpm dev',
    )
    expect(formatSetupGuidance({ ...base, packageManager: 'npm' })).toContain(
      'cd ./backend/email && npm run dev',
    )
    expect(formatSetupGuidance({ ...base, packageManager: 'yarn' })).toContain(
      'cd ./backend/email && yarn dev',
    )
    expect(formatSetupGuidance({ ...base, packageManager: 'bun' })).toContain(
      'cd ./backend/email && bun run dev',
    )
  })
})
