import { chmod, copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { CapabilityManifest, ProviderManifest } from '@plughub_/core'

const EXCLUDED_NAMES = new Set([
  'node_modules',
  'dist',
  '.turbo',
  'tests',
  '.git',
  'core',
  '.env',
  '.env.bak',
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  '.DS_Store',
])

const EXCLUDED_SUFFIXES = ['.tsbuildinfo']

export interface ScaffoldOptions {
  providerDir: string
  targetDir: string
  capability: CapabilityManifest
  provider: ProviderManifest
  force?: boolean
}

export interface ScaffoldResult {
  targetDir: string
  filesCopied: string[]
  dependencies: string[]
}

export class ScaffoldError extends Error {
  readonly code: 'TARGET_EXISTS' | 'SCAFFOLD_FAILED'

  constructor(message: string, code: 'TARGET_EXISTS' | 'SCAFFOLD_FAILED' = 'SCAFFOLD_FAILED') {
    super(message)
    this.name = 'ScaffoldError'
    this.code = code
  }
}

export async function scaffoldProvider(options: ScaffoldOptions): Promise<ScaffoldResult> {
  const { providerDir, targetDir, capability, provider, force = false } = options
  const targetExists = await pathExists(targetDir)

  if (!force && targetExists) {
    throw new ScaffoldError(
      `${targetDir} already exists.\nRemove it first, or re-run with --force to overwrite.`,
      'TARGET_EXISTS',
    )
  }

  let previousEnv: string | null = null
  let previousProvider: string | undefined
  if (targetExists && force) {
    previousProvider = await readInstalledProvider(targetDir)
    try {
      previousEnv = await readFile(join(targetDir, '.env'), 'utf8')
    } catch {
      previousEnv = null
    }
    await rm(targetDir, { recursive: true, force: true })
  }

  await mkdir(targetDir, { recursive: true })

  const filesCopied: string[] = []
  await copyDirectory(providerDir, targetDir, filesCopied)

  const envExamplePath = join(targetDir, '.env.example')
  const envPath = join(targetDir, '.env')

  if (await pathExists(envExamplePath)) {
    await copyFile(envExamplePath, envPath)
    await chmod(envPath, 0o600).catch(() => undefined)
    filesCopied.push(relative(process.cwd(), envPath))
  }

  if (previousEnv !== null) {
    if (previousProvider === provider.id) {
      await writeFile(envPath, previousEnv, { mode: 0o600 })
    } else {
      const backupPath = join(targetDir, '.env.bak')
      await writeFile(backupPath, previousEnv, { mode: 0o600 })
      filesCopied.push(relative(process.cwd(), backupPath))
    }
  }

  await writeGeneratedPackageJson({
    targetDir,
    capability,
    provider,
    filesCopied,
  })
  await writeSmokeTest({ targetDir, capability, provider, filesCopied })

  const dependencies = await readProviderDependencies(providerDir)

  const backkitJson = {
    capability: capability.id,
    capabilityVersion: capability.version,
    provider: provider.id,
    providerVersion: provider.version,
    installedAt: new Date().toISOString(),
  }
  const metaPath = join(targetDir, 'backkit.json')
  await writeFile(metaPath, `${JSON.stringify(backkitJson, null, 2)}\n`)
  filesCopied.push(relative(process.cwd(), metaPath))

  return { targetDir, filesCopied, dependencies }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function readInstalledProvider(targetDir: string): Promise<string | undefined> {
  try {
    const raw = await readFile(join(targetDir, 'backkit.json'), 'utf8')
    const parsed = JSON.parse(raw) as { provider?: unknown }
    return typeof parsed.provider === 'string' ? parsed.provider : undefined
  } catch {
    return undefined
  }
}

async function copyDirectory(source: string, target: string, collected: string[]): Promise<void> {
  const entries = await readdir(source, { withFileTypes: true })

  for (const entry of entries) {
    if (shouldSkip(entry.name)) continue

    const sourcePath = join(source, entry.name)
    const targetPath = join(target, entry.name)

    if (entry.isDirectory()) {
      await mkdir(targetPath, { recursive: true })
      await copyDirectory(sourcePath, targetPath, collected)
    } else if (entry.isFile()) {
      await copyFile(sourcePath, targetPath)
      collected.push(relative(process.cwd(), targetPath))
    }
  }
}

function shouldSkip(name: string): boolean {
  if (EXCLUDED_NAMES.has(name)) return true
  for (const suffix of EXCLUDED_SUFFIXES) {
    if (name.endsWith(suffix)) return true
  }
  return false
}

export async function readProviderDependencies(providerDir: string): Promise<string[]> {
  try {
    const raw = await readFile(join(providerDir, 'package.json'), 'utf8')
    const pkg = JSON.parse(raw) as { dependencies?: Record<string, string> }
    return Object.entries(pkg.dependencies ?? {}).map(([name, version]) => `${name}@${version}`)
  } catch {
    return []
  }
}

async function writeGeneratedPackageJson(options: {
  targetDir: string
  capability: CapabilityManifest
  provider: ProviderManifest
  filesCopied: string[]
}): Promise<void> {
  const { targetDir, capability, provider, filesCopied } = options
  const packagePath = join(targetDir, 'package.json')
  let pkg: Record<string, unknown>
  try {
    pkg = JSON.parse(await readFile(packagePath, 'utf8')) as Record<string, unknown>
  } catch {
    pkg = { type: 'module' }
  }

  pkg.name = `plughub-backend-${capability.id}-${provider.id}`
  pkg.version = provider.version
  pkg.private = true
  delete pkg.publishConfig
  delete pkg.repository
  delete pkg.homepage
  delete pkg.bugs
  delete pkg.exports
  delete pkg.files

  await writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`)
  filesCopied.push(relative(process.cwd(), packagePath))
}

async function writeSmokeTest(options: {
  targetDir: string
  capability: CapabilityManifest
  provider: ProviderManifest
  filesCopied: string[]
}): Promise<void> {
  const { targetDir, capability, provider, filesCopied } = options
  const testsDir = join(targetDir, 'tests')
  await mkdir(testsDir, { recursive: true })
  const testPath = join(testsDir, 'smoke.test.ts')

  let content: string
  if (capability.id === 'email') {
    const invalidConfig =
      provider.id === 'smtp' ? `{ host: '', port: 0, user: '', password: '' }` : `{ apiKey: '' }`
    content = `import { describe, expect, it } from 'vitest'
import { createEmailService, EmailError, SendEmailInputSchema } from '../src/index.js'

describe('generated ${capability.id} provider (${provider.id})', () => {
  it('validates email input before sending', () => {
    const valid = {
      from: { address: 'sender@example.com' },
      to: [{ address: 'recipient@example.com' }],
      subject: 'Hello',
      text: 'Hello from the generated provider.',
    }
    expect(SendEmailInputSchema.safeParse(valid).success).toBe(true)
    expect(
      SendEmailInputSchema.safeParse({
        ...valid,
        subject: 'Hello\\r\\nBcc: injected@example.com',
      }).success,
    ).toBe(false)
  })

  it('rejects invalid configuration at construction', () => {
    expect(() => createEmailService(${invalidConfig})).toThrow(EmailError)
  })
})
`
  } else if (capability.id === 'storage') {
    content = `import { describe, expect, it } from 'vitest'
import { createStorageService, StorageError } from '../src/index.js'

describe('generated ${capability.id} provider (${provider.id})', () => {
  it('creates an in-process storage service with cleanup methods', () => {
    const storage = createStorageService({
      endpoint: 'http://127.0.0.1:9000',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
    })
    expect(typeof storage.uploadFile).toBe('function')
    expect(typeof storage.getDownloadUrl).toBe('function')
    expect(typeof storage.deleteFile).toBe('function')
    expect(typeof storage.close).toBe('function')
    expect(typeof storage.destroy).toBe('function')
    expect(typeof storage.dispose).toBe('function')
    storage.close()
  })

  it('rejects invalid configuration at construction', () => {
    expect(() =>
      createStorageService({
        endpoint: 'ftp://127.0.0.1:21',
        accessKeyId: 'test-key',
        secretAccessKey: 'test-secret',
      }),
    ).toThrow(StorageError)
  })
})
`
  } else {
    content = `import { describe, expect, it } from 'vitest'

describe('generated ${capability.id} provider (${provider.id})', () => {
  it('loads the generated provider entry point', async () => {
    const module = await import('../src/index.js')
    expect(module).toBeDefined()
  })
})
`
  }

  await writeFile(testPath, content)
  filesCopied.push(relative(process.cwd(), testPath))
}
