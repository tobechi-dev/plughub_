import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CapabilityManifest, ProviderManifest } from '@plughub_/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { scaffoldProvider } from '../src/lib/scaffold.js'

let tmp: string
let providerDir: string
let targetDir: string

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

const provider: ProviderManifest = {
  schemaVersion: '1',
  kind: 'provider',
  id: 'smtp',
  capability: 'email',
  version: '0.1.0',
  name: 'SMTP',
  description: 'Send via SMTP.',
  status: 'experimental',
  selfHosted: true,
  managed: false,
  language: 'typescript',
  config: {},
}

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-add-'))
  providerDir = join(tmp, 'provider')
  targetDir = join(tmp, 'target')

  await mkdir(join(providerDir, 'src'), { recursive: true })
  await mkdir(join(providerDir, 'tests'), { recursive: true })
  await mkdir(join(providerDir, 'dist'), { recursive: true })

  await writeFile(join(providerDir, 'src', 'index.ts'), 'export {}\n')
  await writeFile(join(providerDir, 'tests', 'unit.test.ts'), 'test\n')
  await writeFile(join(providerDir, 'dist', 'index.js'), 'built\n')
  await writeFile(join(providerDir, 'README.md'), '# SMTP\n')
  await writeFile(join(providerDir, '.env.example'), 'SMTP_HOST=localhost\n')
  await writeFile(
    join(providerDir, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { module: 'NodeNext' }, include: ['src/**/*'] }),
  )
  await writeFile(
    join(providerDir, 'package.json'),
    JSON.stringify({
      name: '@plughub_/provider-email-smtp',
      version: '0.0.0',
      type: 'module',
      publishConfig: { access: 'public' },
      repository: { type: 'git', url: 'https://example.com/repo.git' },
      homepage: 'https://example.com',
      bugs: { url: 'https://example.com/issues' },
      files: ['dist', 'README.md'],
      exports: { '.': './dist/index.js' },
      scripts: {
        build: 'tsc',
        dev: 'tsx watch --env-file=.env src/main.ts',
        test: 'vitest run',
      },
      dependencies: { hono: '^5.0.3', zod: '^4.6.7' },
      devDependencies: { typescript: '^7.1.2', vitest: '^5.1.2' },
    }),
  )
})

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

describe('scaffoldProvider', () => {
  it('copies source files to the target directory', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const root = await readdir(targetDir)
    expect(root).toContain('src')
    expect(root).toContain('README.md')
    expect(root).toContain('tsconfig.json')
  })

  it('skips tests, dist, and node_modules', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const root = await readdir(targetDir)
    expect(root).not.toContain('dist')
    expect(root).not.toContain('node_modules')

    const tests = await readdir(join(targetDir, 'tests'))
    expect(tests).toEqual(['smoke.test.ts'])
  })

  it('copies .env.example and creates .env without provider secrets', async () => {
    await writeFile(join(providerDir, '.env'), 'SECRET=xxx\n')
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const root = await readdir(targetDir)
    expect(root).toContain('.env.example')
    expect(root).toContain('.env')

    const env = await readFile(join(targetDir, '.env'), 'utf8')
    expect(env).toBe('SMTP_HOST=localhost\n')
    expect(env).not.toContain('SECRET')
  })

  it('normalizes generated package metadata to a private local package', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const pkg = JSON.parse(await readFile(join(targetDir, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >

    expect(pkg.name).toBe('plughub-backend-email-smtp')
    expect(pkg.version).toBe('0.1.0')
    expect(pkg.private).toBe(true)
    expect(pkg.publishConfig).toBeUndefined()
    expect(pkg.repository).toBeUndefined()
    expect(pkg.homepage).toBeUndefined()
    expect(pkg.bugs).toBeUndefined()
    expect(pkg.exports).toBeUndefined()
    expect(pkg.files).toBeUndefined()
    expect(pkg.scripts).toMatchObject({
      build: 'tsc',
      dev: 'tsx watch --env-file=.env src/main.ts',
      test: 'vitest run',
    })
    expect(pkg.dependencies).toEqual({ hono: '^5.0.3', zod: '^4.6.7' })
  })

  it('writes a runnable smoke test for the generated provider', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const smoke = await readFile(join(targetDir, 'tests', 'smoke.test.ts'), 'utf8')
    expect(smoke).toContain(
      "import { createEmailService, EmailError, SendEmailInputSchema } from '../src/index.js'",
    )
    expect(smoke).toContain('generated email provider (smtp)')
    expect(smoke).toContain('rejects invalid configuration at construction')
  })

  it('writes backkit.json with install metadata', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const raw = await readFile(join(targetDir, 'backkit.json'), 'utf8')
    const meta = JSON.parse(raw) as Record<string, unknown>
    expect(meta.capability).toBe('email')
    expect(meta.provider).toBe('smtp')
    expect(meta.capabilityVersion).toBe('0.1.0')
    expect(meta.providerVersion).toBe('0.1.0')
    expect(meta.installedAt).toEqual(expect.any(String))
  })

  it('returns provider dependencies with their version ranges', async () => {
    const result = await scaffoldProvider({ providerDir, targetDir, capability, provider })
    expect(result.dependencies).toContain('hono@^5.0.3')
    expect(result.dependencies).toContain('zod@^4.6.7')
  })

  it('throws if the target directory already exists', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    await expect(
      scaffoldProvider({ providerDir, targetDir, capability, provider }),
    ).rejects.toThrow(/already exists/)
  })

  it('throws a TARGET_EXISTS scaffold error when the target directory already exists', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    await expect(
      scaffoldProvider({ providerDir, targetDir, capability, provider }),
    ).rejects.toMatchObject({ name: 'ScaffoldError', code: 'TARGET_EXISTS' })
  })

  it('cleans stale files and preserves .env when forcing the same provider', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    await writeFile(join(targetDir, '.env'), 'SMTP_HOST=custom.example\n')
    await writeFile(join(targetDir, 'src', 'stale.ts'), 'export const stale = true\n')

    const result = await scaffoldProvider({
      providerDir,
      targetDir,
      capability,
      provider,
      force: true,
    })

    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe('SMTP_HOST=custom.example\n')
    await expect(readFile(join(targetDir, 'src', 'stale.ts'), 'utf8')).rejects.toThrow()
    await expect(readFile(join(targetDir, '.env.bak'), 'utf8')).rejects.toThrow()
    expect(result.filesCopied.some((entry) => entry.endsWith('.bak'))).toBe(false)
  })

  it('backs up .env and refreshes it when forcing a provider switch', async () => {
    await scaffoldProvider({ providerDir, targetDir, capability, provider })
    const providerMetaPath = join(targetDir, 'backkit.json')
    const providerMeta = JSON.parse(await readFile(providerMetaPath, 'utf8')) as Record<
      string,
      unknown
    >
    await writeFile(providerMetaPath, JSON.stringify({ ...providerMeta, provider: 'resend' }))
    await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=user-value\n')
    await writeFile(join(targetDir, 'src', 'stale-resend.ts'), 'stale\n')

    const result = await scaffoldProvider({
      providerDir,
      targetDir,
      capability,
      provider,
      force: true,
    })

    expect(await readFile(join(targetDir, '.env.bak'), 'utf8')).toBe('RESEND_API_KEY=user-value\n')
    expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe('SMTP_HOST=localhost\n')
    await expect(readFile(join(targetDir, 'src', 'stale-resend.ts'), 'utf8')).rejects.toThrow()
    expect(result.filesCopied.some((entry) => entry.endsWith('.env.bak'))).toBe(true)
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
