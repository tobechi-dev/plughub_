import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CapabilityManifest, ProviderManifest } from '@plughub_/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildEmailScaffoldPlan, EmailMetadataError } from '../src/lib/emailIntegration.js'
import { rollbackScaffold, scaffoldProvider } from '../src/lib/scaffold.js'

let tmp: string
let targetDir: string

const emailCapability: CapabilityManifest = {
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

const smtpProvider: ProviderManifest = {
  schemaVersion: '1',
  kind: 'provider',
  id: 'smtp',
  capability: 'email',
  version: '0.2.0',
  name: 'SMTP',
  description: 'Send via SMTP.',
  status: 'experimental',
  selfHosted: true,
  managed: false,
  language: 'typescript',
  config: {
    SMTP_HOST: { type: 'string', required: true, description: 'SMTP host.' },
    SMTP_PORT: { type: 'number', required: false, description: 'SMTP port.', default: 587 },
    SMTP_USER: { type: 'string', required: true, description: 'SMTP user.' },
    SMTP_PASSWORD: {
      type: 'string',
      required: true,
      description: 'SMTP password.',
      secret: true,
    },
  },
  deploy: { type: 'none' },
  packages: {
    provider: { name: '@plughub_/provider-email-smtp', range: '^0.3.0' },
    canonical: { name: '@plughub_/email', range: '^0.1.0' },
  },
}

const resendProvider: ProviderManifest = {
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
      description: 'Resend API key.',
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
  schemaVersion: '1',
  kind: 'capability',
  id: 'storage',
  version: '0.1.0',
  name: 'Storage',
  description: 'Store files.',
  status: 'experimental',
  contracts: [{ type: 'openapi', path: './openapi.yaml' }],
  exports: [{ name: 'uploadFile', description: 'Upload a file.' }],
  tags: [],
}

const s3Provider: ProviderManifest = {
  schemaVersion: '1',
  kind: 'provider',
  id: 's3',
  capability: 'storage',
  version: '0.2.0',
  name: 'S3',
  description: 'Store files in S3-compatible object storage.',
  status: 'experimental',
  selfHosted: true,
  managed: false,
  language: 'typescript',
  config: {
    S3_ENDPOINT: { type: 'string', required: true, description: 'Endpoint.' },
  },
  deploy: { type: 'none' },
}

let providerDir: string

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-add-'))
  targetDir = join(tmp, 'target')
  providerDir = join(tmp, 'provider')

  await mkdir(join(providerDir, 'src'), { recursive: true })
  await mkdir(join(providerDir, 'tests'), { recursive: true })
  await mkdir(join(providerDir, 'dist'), { recursive: true })

  await writeFile(join(providerDir, 'src', 'index.ts'), 'export {}\n')
  await writeFile(join(providerDir, 'tests', 'unit.test.ts'), 'test\n')
  await writeFile(join(providerDir, 'dist', 'index.js'), 'built\n')
  await writeFile(join(providerDir, 'README.md'), '# Storage S3\n')
  await writeFile(join(providerDir, '.env.example'), 'S3_ENDPOINT=http://127.0.0.1:9000\n')
  await writeFile(
    join(providerDir, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { module: 'NodeNext' }, include: ['src/**/*'] }),
  )
  await writeFile(
    join(providerDir, 'package.json'),
    JSON.stringify({
      name: '@plughub_/provider-storage-s3',
      version: '0.2.0',
      type: 'module',
      publishConfig: { access: 'public' },
      repository: { type: 'git', url: 'https://example.com/repo.git' },
      homepage: 'https://example.com',
      bugs: { url: 'https://example.com/issues' },
      files: ['dist', 'README.md'],
      exports: { '.': './dist/index.js' },
      scripts: {
        build: 'tsc',
        prepack: 'pnpm build',
        test: 'vitest run',
      },
      dependencies: { '@aws-sdk/client-s3': '^3.0.0', zod: '^4.6.7' },
      devDependencies: { typescript: '^7.1.2', vitest: '^5.1.2' },
    }),
  )
})

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

describe('scaffoldProvider email package generation', () => {
  it('generates an in-process package-based scaffold by default with no copied runtime', async () => {
    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: resendProvider,
    })

    expect(result.mode).toBe('in-process')
    expect(result.dependencies).toEqual([
      '@plughub_/email@^0.1.0',
      '@plughub_/provider-email-resend@^0.2.0',
    ])
    expect(result.filesCopied).toContain(
      relative(process.cwd(), join(targetDir, 'src', 'email.ts')),
    )

    const pkg = JSON.parse(await readFile(join(targetDir, 'package.json'), 'utf8')) as {
      name: string
      private: boolean
      version: string
      scripts: Record<string, string>
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
      prepack?: string
      files?: unknown
    }
    expect(pkg.name).toBe('plughub-backend-email-resend')
    expect(pkg.private).toBe(true)
    expect(pkg.version).toBe('0.0.0')
    expect(pkg.prepack).toBeUndefined()
    expect(pkg.files).toBeUndefined()
    expect(pkg.dependencies).toEqual({
      '@plughub_/email': '^0.1.0',
      '@plughub_/provider-email-resend': '^0.2.0',
    })
    expect(pkg.dependencies['@plughub_/email-hono']).toBeUndefined()
    expect(pkg.dependencies.hono).toBeUndefined()
    expect(pkg.scripts.dev).toBeUndefined()
    expect(pkg.scripts.start).toBeUndefined()
    expect(pkg.scripts.build).toBe('tsc')
    expect(pkg.scripts.typecheck).toBe('tsc --noEmit')
    expect(pkg.scripts.test).toBe('vitest run')

    const files = await readdir(join(targetDir, 'src'))
    expect(files).toEqual(['email.ts'])
    await expect(readFile(join(targetDir, 'src', 'main.ts'), 'utf8')).rejects.toThrow()
    await expect(readFile(join(targetDir, 'src', 'app.ts'), 'utf8')).rejects.toThrow()
    await expect(readFile(join(targetDir, 'docker-compose.yml'), 'utf8')).rejects.toThrow()

    const emailSource = await readFile(join(targetDir, 'src', 'email.ts'), 'utf8')
    expect(emailSource).toContain("from '@plughub_/provider-email-resend'")
    expect(emailSource).toContain('createEmailService(loadConfig(env))')
    expect(emailSource).not.toContain('SendEmailInputSchema')
    expect(emailSource).not.toContain('class EmailError')

    const env = await readFile(join(targetDir, '.env'), 'utf8')
    expect(env).toContain('RESEND_API_KEY=replace-me')
    expect(env).not.toContain('@plughub_/email-hono')
    const envStat = await stat(join(targetDir, '.env'))
    expect(envStat.mode & 0o777).toBe(0o600)

    const tsconfig = JSON.parse(await readFile(join(targetDir, 'tsconfig.json'), 'utf8')) as {
      extends?: unknown
      compilerOptions?: unknown
    }
    expect(tsconfig.extends).toBeUndefined()
    expect(tsconfig.compilerOptions).toBeTypeOf('object')

    const readme = await readFile(join(targetDir, 'README.md'), 'utf8')
    expect(readme).toContain('in-process')
    expect(readme).toContain('does not include an HTTP server')
    expect(readme).toContain('no copied capability runtime source')

    const smoke = await readFile(join(targetDir, 'tests', 'smoke.test.ts'), 'utf8')
    expect(smoke).toContain("from '@plughub_/email'")
    expect(smoke).toContain("from '../src/email.js'")
    expect(smoke).toContain('EmailError')

    const meta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(meta.capability).toBe('email')
    expect(meta.provider).toBe('resend')
    expect(meta.mode).toBe('in-process')
    expect(meta.generatorVersion).toEqual(expect.any(String))
    expect(meta.capabilityVersion).toBe('0.1.0')
    expect(meta.providerVersion).toBe('0.1.0')
    expect(meta.packages).toEqual({
      canonical: { name: '@plughub_/email', range: '^0.1.0' },
      provider: { name: '@plughub_/provider-email-resend', range: '^0.2.0' },
      integration: null,
      hostDependencies: [],
    })
    expect(meta.generatedFiles).toEqual([
      '.env',
      '.env.example',
      'README.md',
      'backkit.json',
      'package.json',
      'src/email.ts',
      'tests/smoke.test.ts',
      'tsconfig.json',
    ])
    expect(meta.installedAt).toEqual(expect.any(String))
    expect(meta.dependencies).toEqual({
      '@plughub_/email': '^0.1.0',
      '@plughub_/provider-email-resend': '^0.2.0',
    })

    const generatedTree = await readdir(targetDir)
    expect(generatedTree).not.toContain('dist')
    expect(generatedTree).not.toContain('node_modules')
  })

  it('generates an explicit HTTP scaffold with declared package dependencies and guardrails', async () => {
    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: smtpProvider,
      mode: 'http',
    })

    expect(result.mode).toBe('http')
    expect(result.packages?.integration).toEqual({
      name: '@plughub_/email-hono',
      range: '^0.1.0',
    })
    expect(result.packages?.hostDependencies).toEqual([
      { name: 'hono', range: '^5.0.3' },
      { name: '@hono/node-server', range: '^2.1.12' },
    ])
    expect(result.dependencies).toEqual([
      '@plughub_/email@^0.1.0',
      '@plughub_/provider-email-smtp@^0.3.0',
      '@plughub_/email-hono@^0.1.0',
      'hono@^5.0.3',
      '@hono/node-server@^2.1.12',
    ])

    const pkg = JSON.parse(await readFile(join(targetDir, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    expect(pkg.dependencies).toEqual({
      '@plughub_/email': '^0.1.0',
      '@plughub_/provider-email-smtp': '^0.3.0',
      '@plughub_/email-hono': '^0.1.0',
      hono: '^5.0.3',
      '@hono/node-server': '^2.1.12',
    })
    expect(pkg.scripts.dev).toBe('tsx watch --env-file=.env src/main.ts')
    expect(pkg.scripts.start).toBe('node --env-file=.env dist/main.js')
    expect(pkg.devDependencies.tsx).toBeDefined()

    const files = (await readdir(join(targetDir, 'src'))).sort()
    expect(files).toEqual(['app.ts', 'email.ts', 'main.ts'])

    const main = await readFile(join(targetDir, 'src', 'main.ts'), 'utf8')
    expect(main).toContain("host === '127.0.0.1'")
    expect(main).toContain('no authentication')
    expect(main).toContain('SEC-02')
    expect(main).not.toContain("'0.0.0.0'")

    const app = await readFile(join(targetDir, 'src', 'app.ts'), 'utf8')
    expect(app).toContain("from '@plughub_/email-hono'")
    expect(app).toContain('readBoundedBody')
    expect(app).toContain('inFlight')
    expect(app).toContain('requestTimeoutMs')
    expect(app).toContain('413')
    expect(app).toContain('503')
    expect(app).toContain('504')

    const env = await readFile(join(targetDir, '.env'), 'utf8')
    expect(env).toContain('HOST=127.0.0.1')
    expect(env).toContain('PORT=8787')
    expect(env).toContain('MAX_BODY_BYTES=1048576')
    expect(env).toContain('SEC-02')

    const readme = await readFile(join(targetDir, 'README.md'), 'utf8')
    expect(readme).toContain('no authentication')
    expect(readme).toContain('no authorization')
    expect(readme).toContain('no rate limiting')
    expect(readme).toContain('no TLS')
    expect(readme).toContain('SEC-02 remains open')
    expect(readme).toContain('127.0.0.1')

    const meta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(meta.mode).toBe('http')
    expect(meta.generatedFiles).toContain('src/app.ts')
    expect(meta.generatedFiles).toContain('src/main.ts')
  })

  it('validates email scaffold mode directly before building a plan', () => {
    for (const mode of ['bogus', '', null, 'HTTP']) {
      expect(() =>
        buildEmailScaffoldPlan({
          capability: emailCapability,
          provider: smtpProvider,
          mode: mode as never,
        }),
      ).toThrowError(EmailMetadataError)
    }
    expect(
      buildEmailScaffoldPlan({ capability: emailCapability, provider: smtpProvider }).mode,
    ).toBe('in-process')
  })

  it('rejects unsupported email scaffold modes at runtime', async () => {
    for (const mode of ['bogus', '', null, 'HTTP']) {
      await expect(
        scaffoldProvider({
          targetDir,
          capability: emailCapability,
          provider: smtpProvider,
          mode: mode as never,
        }),
      ).rejects.toMatchObject({
        name: 'ScaffoldError',
        code: 'INVALID_REGISTRY_METADATA',
        message: expect.stringContaining('Unsupported email scaffold mode'),
      })
      await expect(stat(targetDir)).rejects.toThrow()
    }
  })

  it('fails clearly on missing or invalid metadata without falling back to source copies', async () => {
    const missing: CapabilityManifest = { ...emailCapability }
    delete missing.packages
    await expect(
      scaffoldProvider({ targetDir, capability: missing, provider: resendProvider }),
    ).rejects.toMatchObject({ name: 'ScaffoldError', code: 'INVALID_REGISTRY_METADATA' })
    await expect(stat(targetDir)).rejects.toThrow()

    const invalidRange: ProviderManifest = {
      ...resendProvider,
      packages: {
        provider: { name: '@plughub_/provider-email-resend', range: 'workspace:*' },
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
      },
    }
    await expect(
      scaffoldProvider({ targetDir, capability: emailCapability, provider: invalidRange }),
    ).rejects.toMatchObject({ code: 'INVALID_REGISTRY_METADATA' })

    const noHttpIntegration: CapabilityManifest = {
      ...emailCapability,
      packages: {
        canonical: { name: '@plughub_/email', range: '^0.1.0' },
        integrations: [],
      },
    }
    await expect(
      scaffoldProvider({
        targetDir,
        capability: noHttpIntegration,
        provider: resendProvider,
        mode: 'http',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REGISTRY_METADATA' })
  })

  it('refuses to overwrite an existing target without --force', async () => {
    await scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider })
    await writeFile(join(targetDir, 'custom-user-file.txt'), 'keep me\n')

    await expect(
      scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider }),
    ).rejects.toMatchObject({ name: 'ScaffoldError', code: 'TARGET_EXISTS' })

    expect(await readFile(join(targetDir, 'custom-user-file.txt'), 'utf8')).toBe('keep me\n')
    const entries = await readdir(tmp)
    expect(entries.filter((entry) => entry.includes('.backup-'))).toEqual([])
  })

  it('creates a backup before forced overwrite and preserves user files and .env for the same provider', async () => {
    await scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider })
    await writeFile(join(targetDir, 'custom-user-file.txt'), 'user data\n')
    await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=user-key\n')
    await writeFile(join(targetDir, 'src', 'stale.ts'), 'export const stale = true\n')

    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: resendProvider,
      force: true,
    })

    expect(result.backupDir).toBeDefined()
    const backupDir = result.backupDir as string
    expect(await readFile(join(backupDir, 'custom-user-file.txt'), 'utf8')).toBe('user data\n')
    expect(await readFile(join(backupDir, '.env'), 'utf8')).toBe('RESEND_API_KEY=user-key\n')
    expect(await readFile(join(backupDir, 'src', 'stale.ts'), 'utf8')).toBe(
      'export const stale = true\n',
    )

    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe('RESEND_API_KEY=user-key\n')
    expect((await stat(join(targetDir, '.env'))).mode & 0o777).toBe(0o600)
    await expect(readFile(join(targetDir, '.env.bak'), 'utf8')).rejects.toThrow()
    await expect(readFile(join(targetDir, 'src', 'stale.ts'), 'utf8')).rejects.toThrow()
    await expect(readFile(join(targetDir, 'custom-user-file.txt'), 'utf8')).rejects.toThrow()
    expect(await readFile(join(backupDir, 'backkit.json'), 'utf8')).toContain(
      '"provider": "resend"',
    )
  })

  it('writes .env.bak with mode 0600 on forced provider switch and restores on switch', async () => {
    await scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider })
    await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=user-key\n')
    await writeFile(join(targetDir, 'custom.txt'), 'important\n')

    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: smtpProvider,
      force: true,
    })

    expect(result.backupDir).toBeDefined()
    expect(await readFile(join(result.backupDir as string, 'custom.txt'), 'utf8')).toBe(
      'important\n',
    )
    expect(await readFile(join(targetDir, '.env.bak'), 'utf8')).toBe('RESEND_API_KEY=user-key\n')
    expect((await stat(join(targetDir, '.env.bak'))).mode & 0o777).toBe(0o600)
    expect((await stat(join(targetDir, '.env'))).mode & 0o777).toBe(0o600)
    const env = await readFile(join(targetDir, '.env'), 'utf8')
    expect(env).toContain('SMTP_HOST=replace-me')
    expect(env).not.toContain('RESEND_API_KEY')
    const meta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as {
      provider: string
    }
    expect(meta.provider).toBe('smtp')
  })

  it('validates metadata before touching an existing target under --force', async () => {
    await scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider })
    await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=keep\n')
    const invalid: CapabilityManifest = { ...emailCapability }
    delete invalid.packages

    await expect(
      scaffoldProvider({
        targetDir,
        capability: invalid,
        provider: resendProvider,
        force: true,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REGISTRY_METADATA' })

    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe('RESEND_API_KEY=keep\n')
    const entries = await readdir(tmp)
    expect(entries.filter((entry) => entry.includes('.backup-'))).toEqual([])
  })

  it('rolls back a forced scaffold to its backup while preserving user data and the backup', async () => {
    await scaffoldProvider({ targetDir, capability: emailCapability, provider: resendProvider })
    await writeFile(join(targetDir, 'custom-user-file.txt'), 'keep on rollback\n')
    await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=user-key\n')

    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: smtpProvider,
      force: true,
    })
    expect(result.backupDir).toBeDefined()
    expect(await readFile(join(targetDir, 'backkit.json'), 'utf8')).toContain('"provider": "smtp"')
    expect(await readFile(join(targetDir, '.env.bak'), 'utf8')).toBe('RESEND_API_KEY=user-key\n')

    await rollbackScaffold(result)

    expect(await readFile(join(targetDir, 'backkit.json'), 'utf8')).toContain(
      '"provider": "resend"',
    )
    expect(await readFile(join(targetDir, 'custom-user-file.txt'), 'utf8')).toBe(
      'keep on rollback\n',
    )
    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe('RESEND_API_KEY=user-key\n')
    await expect(readFile(join(targetDir, '.env.bak'), 'utf8')).rejects.toThrow()
    expect(await readFile(join(result.backupDir as string, 'custom-user-file.txt'), 'utf8')).toBe(
      'keep on rollback\n',
    )
  })

  it('rolls back a fresh scaffold by removing the generated target', async () => {
    const result = await scaffoldProvider({
      targetDir,
      capability: emailCapability,
      provider: resendProvider,
    })
    expect(result.backupDir).toBeUndefined()
    await expect(readFile(join(targetDir, 'src', 'email.ts'), 'utf8')).resolves.toContain(
      'createEmailServiceFromEnv',
    )

    await rollbackScaffold(result)

    await expect(stat(targetDir)).rejects.toThrow()
  })
})

describe('scaffoldProvider legacy storage path', () => {
  it('preserves the existing Storage source-copy scaffold and smoke test', async () => {
    const result = await scaffoldProvider({
      providerDir,
      targetDir,
      capability: storageCapability,
      provider: s3Provider,
    })

    expect(result.mode).toBe('legacy-source-copy')
    const root = await readdir(targetDir)
    expect(root).toContain('src')
    expect(root).toContain('README.md')
    expect(root).toContain('tsconfig.json')
    expect(root).toContain('.env.example')
    expect(root).toContain('.env')
    expect(root).not.toContain('dist')
    expect(root).not.toContain('node_modules')

    const tests = await readdir(join(targetDir, 'tests'))
    expect(tests).toEqual(['smoke.test.ts'])

    const env = await readFile(join(targetDir, '.env'), 'utf8')
    expect(env).toBe('S3_ENDPOINT=http://127.0.0.1:9000\n')
    expect((await stat(join(targetDir, '.env'))).mode & 0o777).toBe(0o600)

    const pkg = JSON.parse(await readFile(join(targetDir, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(pkg.name).toBe('plughub-backend-storage-s3')
    expect(pkg.version).toBe('0.2.0')
    expect(pkg.private).toBe(true)
    expect(pkg.publishConfig).toBeUndefined()
    expect(pkg.repository).toBeUndefined()
    expect(pkg.homepage).toBeUndefined()
    expect(pkg.bugs).toBeUndefined()
    expect(pkg.exports).toBeUndefined()
    expect(pkg.files).toBeUndefined()
    expect(pkg.prepack).toBeUndefined()
    expect(pkg.scripts).toMatchObject({
      build: 'tsc',
      test: 'vitest run',
    })

    const smoke = await readFile(join(targetDir, 'tests', 'smoke.test.ts'), 'utf8')
    expect(smoke).toContain("from '../src/index.js'")
    expect(smoke).toContain('generated storage provider (s3)')
    expect(smoke).toContain('rejects invalid configuration at construction')

    const meta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(meta.capability).toBe('storage')
    expect(meta.provider).toBe('s3')
    expect(meta.mode).toBe('legacy-source-copy')
    expect(meta.capabilityVersion).toBe('0.1.0')
    expect(meta.providerVersion).toBe('0.2.0')
    expect(meta.installedAt).toEqual(expect.any(String))

    expect(result.dependencies).toContain('@aws-sdk/client-s3@^3.0.0')
  })

  it('keeps Storage backup-first overwrite behavior with .env preservation and backup', async () => {
    await scaffoldProvider({
      providerDir,
      targetDir,
      capability: storageCapability,
      provider: s3Provider,
    })
    await writeFile(join(targetDir, '.env'), 'S3_ENDPOINT=http://custom.example\n')
    await writeFile(join(targetDir, 'custom.txt'), 'keep\n')

    const result = await scaffoldProvider({
      providerDir,
      targetDir,
      capability: storageCapability,
      provider: s3Provider,
      force: true,
    })
    expect(result.backupDir).toBeDefined()
    expect(await readFile(join(result.backupDir as string, 'custom.txt'), 'utf8')).toBe('keep\n')
    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe(
      'S3_ENDPOINT=http://custom.example\n',
    )
    await expect(readFile(join(targetDir, 'custom.txt'), 'utf8')).rejects.toThrow()
  })
})

describe('registry provider tsconfigs', () => {
  it('are self-contained and do not extend a tsconfig outside the provider', async () => {
    const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
    const providers = [
      join(repoRoot, 'registry', 'email', 'providers', 'resend'),
      join(repoRoot, 'registry', 'email', 'providers', 'smtp'),
      join(repoRoot, 'registry', 'storage', 'providers', 's3'),
    ]

    for (const providerDirPath of providers) {
      const raw = await readFile(join(providerDirPath, 'tsconfig.json'), 'utf8')
      const config = JSON.parse(raw) as { extends?: unknown; compilerOptions?: unknown }
      expect(config.extends).toBeUndefined()
      expect(config.compilerOptions).toBeTypeOf('object')
    }
  })
})
