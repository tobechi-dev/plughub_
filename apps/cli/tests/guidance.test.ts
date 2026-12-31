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
  packages: {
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
  },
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
  deploy: { type: 'none' },
  packages: {
    provider: { name: '@plughub_/provider-email-resend', range: '^0.2.0' },
    canonical: { name: '@plughub_/email', range: '^0.1.0' },
  },
}

const storageCapability: CapabilityManifest = {
  ...capability,
  id: 'storage',
  name: 'Storage',
  description: 'Store files.',
}
delete storageCapability.packages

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
delete s3Provider.packages

const emailSummary: CapabilitySummary = { manifest: capability, providers: [emailProvider] }
const storageSummary: CapabilitySummary = {
  manifest: storageCapability,
  providers: [s3Provider],
}

const packages = {
  canonical: { name: '@plughub_/email', range: '^0.1.0' },
  provider: { name: '@plughub_/provider-email-resend', range: '^0.2.0' },
  hostDependencies: [],
}

describe('formatSetupGuidance', () => {
  it('prints install, env, and in-process usage for Email by default', () => {
    const output = formatSetupGuidance({
      capability: emailSummary,
      provider: emailProvider,
      result: {
        targetDir: '/project/backend/email',
        filesCopied: [],
        dependencies: ['@plughub_/email@^0.1.0', '@plughub_/provider-email-resend@^0.2.0'],
        mode: 'in-process',
        packages,
      },
      didInstall: false,
      packageManager: 'npm',
      cwd: '/project',
    })

    expect(output).toContain('Added email (resend) to ./backend/email')
    expect(output).toContain('cd ./backend/email && npm install')
    expect(output).toContain('Set required environment variables in ./backend/email/.env')
    expect(output).toContain('RESEND_API_KEY')
    expect(output).toContain(
      "import { createEmailServiceFromEnv } from './backend/email/src/email.js'",
    )
    expect(output).toContain('Default mode is in-process')
    expect(output).toContain('Use --http explicitly')
    expect(output).not.toContain('Start the provider')
    expect(output).not.toMatch(/\bp?npm (?:run )?dev\b/)
    expect(output).not.toContain('pnpm')
  })

  it('prints HTTP startup, loopback URL, and SEC-02 warnings for explicit --http', () => {
    const output = formatSetupGuidance({
      capability: emailSummary,
      provider: emailProvider,
      result: {
        targetDir: '/project/backend/email',
        filesCopied: [],
        dependencies: ['@plughub_/email@^0.1.0', '@plughub_/email-hono@^0.1.0'],
        mode: 'http',
        backupDir: '/project/backend/email.backup-2026-01-01T00-00-00-000Z',
        packages: {
          ...packages,
          integration: { name: '@plughub_/email-hono', range: '^0.1.0' },
        },
      },
      didInstall: true,
      packageManager: 'npm',
      cwd: '/project',
    })

    expect(output).toContain('Added email (resend) to ./backend/email')
    expect(output).toContain(
      'Previous target backed up to ./backend/email.backup-2026-01-01T00-00-00-000Z',
    )
    expect(output).toContain('Start the generated HTTP server (explicit --http opt-in)')
    expect(output).toContain('cd ./backend/email && npm run dev')
    expect(output).toContain('http://127.0.0.1:8787')
    expect(output).toContain('Not production-hardened')
    expect(output).toContain('No authentication')
    expect(output).toContain('rate limiting')
    expect(output).toContain('TLS')
    expect(output).toContain('SEC-02 remains open')
    expect(output).not.toContain('pnpm')
  })

  it('prints legacy source-copy in-process usage for Storage S3 without regression', () => {
    const output = formatSetupGuidance({
      capability: storageSummary,
      provider: s3Provider,
      result: {
        targetDir: '/project/backend/storage',
        filesCopied: [],
        dependencies: ['@aws-sdk/client-s3@^3.1190.0'],
        mode: 'legacy-source-copy',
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

  it('uses package-manager-appropriate run commands for HTTP mode', () => {
    const base = {
      capability: emailSummary,
      provider: emailProvider,
      result: {
        targetDir: '/project/backend/email',
        filesCopied: [],
        dependencies: ['@plughub_/email@^0.1.0'],
        mode: 'http' as const,
        packages,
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
