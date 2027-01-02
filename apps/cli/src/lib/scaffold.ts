import {
  chmod,
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { CapabilityManifest, PackageRef, ProviderManifest } from '@plughub_/core'
import {
  buildEmailScaffoldPlan,
  EmailMetadataError,
  type EmailScaffoldMode,
  emailDependencyList,
} from './emailIntegration.js'
import { readCliVersion } from './version.js'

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

export type ScaffoldMode = EmailScaffoldMode | 'legacy-source-copy'

export interface ScaffoldOptions {
  /** Required only for legacy source-copy scaffolds (for example Storage S3). */
  providerDir?: string
  targetDir: string
  capability: CapabilityManifest
  provider: ProviderManifest
  force?: boolean
  /** Email generation mode. Defaults to the in-process package integration. */
  mode?: EmailScaffoldMode
}

export interface ScaffoldPackages {
  canonical: PackageRef
  provider: PackageRef
  integration?: PackageRef
  hostDependencies: PackageRef[]
}

export interface ScaffoldResult {
  targetDir: string
  filesCopied: string[]
  dependencies: string[]
  mode: ScaffoldMode
  packages?: ScaffoldPackages
  backupDir?: string
}

export class ScaffoldError extends Error {
  readonly code: 'TARGET_EXISTS' | 'SCAFFOLD_FAILED' | 'INVALID_REGISTRY_METADATA' | 'BACKUP_FAILED'

  constructor(
    message: string,
    code:
      | 'TARGET_EXISTS'
      | 'SCAFFOLD_FAILED'
      | 'INVALID_REGISTRY_METADATA'
      | 'BACKUP_FAILED' = 'SCAFFOLD_FAILED',
  ) {
    super(message)
    this.name = 'ScaffoldError'
    this.code = code
  }
}

export function resolveScaffoldDependencies(
  capability: CapabilityManifest,
  provider: ProviderManifest,
  mode: EmailScaffoldMode,
  providerDir?: string,
): Promise<string[]> | string[] {
  if (capability.id === 'email') {
    try {
      return emailDependencyList(capability, provider, mode)
    } catch (error) {
      if (error instanceof EmailMetadataError) {
        throw new ScaffoldError(error.message, 'INVALID_REGISTRY_METADATA')
      }
      throw error
    }
  }
  return providerDir ? readProviderDependencies(providerDir) : []
}

interface OverwriteContext {
  existed: boolean
  backupDir?: string
  previousEnv?: string
  previousProvider?: string
}

async function prepareOverwrite(targetDir: string, force: boolean): Promise<OverwriteContext> {
  const existed = await pathExists(targetDir)
  if (!existed) return { existed: false }
  if (!force) {
    throw new ScaffoldError(
      `${targetDir} already exists.\nRemove it first, or re-run with --force to back it up and overwrite.`,
      'TARGET_EXISTS',
    )
  }

  const previousEnv = await readTextIfExists(join(targetDir, '.env'))
  const previousProvider = await readInstalledProvider(targetDir)
  const backupDir = await createBackup(targetDir)
  return {
    existed: true,
    backupDir,
    previousEnv: previousEnv ?? undefined,
    previousProvider,
  }
}

async function createBackup(targetDir: string): Promise<string> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  let backupDir = `${targetDir}.backup-${stamp}`
  let suffix = 1
  while (await pathExists(backupDir)) {
    backupDir = `${targetDir}.backup-${stamp}-${suffix}`
    suffix += 1
  }
  try {
    await cp(targetDir, backupDir, { recursive: true, preserveTimestamps: true })
    await chmod(backupDir, 0o700)
  } catch (error) {
    await rm(backupDir, { recursive: true, force: true }).catch(() => undefined)
    throw new ScaffoldError(
      `Could not create backup at ${backupDir} before overwriting ${targetDir}: ${
        error instanceof Error ? error.message : String(error)
      }. No files were changed.`,
      'BACKUP_FAILED',
    )
  }
  return backupDir
}

async function restoreBackup(backupDir: string, targetDir: string): Promise<void> {
  await rm(targetDir, { recursive: true, force: true })
  await cp(backupDir, targetDir, { recursive: true, preserveTimestamps: true })
}

/**
 * Undo a completed scaffold when a later step fails. Restores the previous
 * target contents from the backup when one exists, or removes the newly
 * created target when there was no previous target. Any backup is preserved
 * for manual recovery.
 */
export async function rollbackScaffold(result: ScaffoldResult): Promise<void> {
  if (result.backupDir) {
    await restoreBackup(result.backupDir, result.targetDir)
    return
  }
  await rm(result.targetDir, { recursive: true, force: true })
}

export async function scaffoldProvider(options: ScaffoldOptions): Promise<ScaffoldResult> {
  const { capability, provider, targetDir, force = false } = options
  const mode = options.mode === undefined ? 'in-process' : options.mode

  if (capability.id === 'email') {
    let plan: ReturnType<typeof buildEmailScaffoldPlan>
    try {
      plan = buildEmailScaffoldPlan({ capability, provider, mode })
    } catch (error) {
      if (error instanceof EmailMetadataError) {
        throw new ScaffoldError(error.message, 'INVALID_REGISTRY_METADATA')
      }
      throw error
    }

    let overwrite: OverwriteContext
    try {
      overwrite = await prepareOverwrite(targetDir, force)
    } catch (error) {
      if (error instanceof ScaffoldError) throw error
      throw new ScaffoldError(
        `Failed to prepare ${targetDir}: ${error instanceof Error ? error.message : String(error)}`,
        'SCAFFOLD_FAILED',
      )
    }

    try {
      if (overwrite.existed) await rm(targetDir, { recursive: true, force: true })
      await mkdir(targetDir, { recursive: true })

      for (const [relativePath, content] of Object.entries(plan.files).sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        await writeTargetFile(join(targetDir, relativePath), content)
      }

      let wroteEnvBackup = false
      if (overwrite.previousEnv !== undefined) {
        if (overwrite.previousProvider === provider.id) {
          await writeEnvFile(join(targetDir, '.env'), overwrite.previousEnv)
        } else {
          await writeEnvFile(join(targetDir, '.env'), plan.envExample)
          await writeEnvFile(join(targetDir, '.env.bak'), overwrite.previousEnv)
          wroteEnvBackup = true
        }
      } else {
        await writeEnvFile(join(targetDir, '.env'), plan.envExample)
      }

      const filesCopied = [
        ...Object.keys(plan.files),
        '.env',
        ...(wroteEnvBackup ? ['.env.bak'] : []),
      ]
        .sort()
        .map((file) => relative(process.cwd(), join(targetDir, file)))

      return {
        targetDir,
        filesCopied,
        dependencies: plan.dependencyList,
        mode,
        packages: plan.packages,
        ...(overwrite.backupDir ? { backupDir: overwrite.backupDir } : {}),
      }
    } catch (error) {
      let restored = false
      if (overwrite.backupDir) {
        try {
          await restoreBackup(overwrite.backupDir, targetDir)
          restored = true
        } catch {
          restored = false
        }
      } else {
        await rm(targetDir, { recursive: true, force: true }).catch(() => undefined)
      }
      const message = error instanceof Error ? error.message : String(error)
      const backupNote = overwrite.backupDir
        ? restored
          ? ` Previous contents were restored from ${overwrite.backupDir}.`
          : ` Backup remains available at ${overwrite.backupDir}.`
        : ''
      throw new ScaffoldError(
        `Failed to generate ${targetDir}: ${message}.${backupNote}`,
        error instanceof ScaffoldError ? error.code : 'SCAFFOLD_FAILED',
      )
    }
  }

  // Legacy source-copy scaffold path (Storage S3 and other non-package capabilities).
  if (!options.providerDir) {
    throw new ScaffoldError(
      `Legacy source-copy scaffold for capability "${capability.id}" requires a provider directory.`,
      'SCAFFOLD_FAILED',
    )
  }
  const providerDir = options.providerDir
  let overwrite: OverwriteContext
  try {
    overwrite = await prepareOverwrite(targetDir, force)
  } catch (error) {
    if (error instanceof ScaffoldError) throw error
    throw new ScaffoldError(
      `Failed to prepare ${targetDir}: ${error instanceof Error ? error.message : String(error)}`,
      'SCAFFOLD_FAILED',
    )
  }

  try {
    if (overwrite.existed) await rm(targetDir, { recursive: true, force: true })
    await mkdir(targetDir, { recursive: true })

    const filesCopied: string[] = []
    await copyDirectory(providerDir, targetDir, filesCopied)

    const envExamplePath = join(targetDir, '.env.example')
    const envPath = join(targetDir, '.env')
    let envExample: string | undefined
    if (await pathExists(envExamplePath)) {
      envExample = await readFile(envExamplePath, 'utf8')
      await writeEnvFile(envPath, envExample)
      filesCopied.push(relative(process.cwd(), envPath))
    }

    if (overwrite.previousEnv !== undefined) {
      if (overwrite.previousProvider === provider.id) {
        await writeEnvFile(envPath, overwrite.previousEnv)
      } else {
        const backupPath = join(targetDir, '.env.bak')
        await writeEnvFile(backupPath, overwrite.previousEnv)
        filesCopied.push(relative(process.cwd(), backupPath))
      }
    }

    await writeGeneratedPackageJson({ targetDir, capability, provider, filesCopied })
    await writeSmokeTest({ targetDir, capability, provider, filesCopied })

    const dependencies = await readProviderDependencies(providerDir)
    const metadata = {
      generator: 'backkit',
      generatorVersion: readCliVersion(),
      capability: capability.id,
      capabilityVersion: capability.version,
      provider: provider.id,
      providerVersion: provider.version,
      mode: 'legacy-source-copy',
      installedAt: new Date().toISOString(),
    }
    const metaPath = join(targetDir, 'backkit.json')
    await writeTargetFile(metaPath, `${JSON.stringify(metadata, null, 2)}\n`)
    filesCopied.push(relative(process.cwd(), metaPath))

    return {
      targetDir,
      filesCopied,
      dependencies,
      mode: 'legacy-source-copy',
      ...(overwrite.backupDir ? { backupDir: overwrite.backupDir } : {}),
    }
  } catch (error) {
    let restored = false
    if (overwrite.backupDir) {
      try {
        await restoreBackup(overwrite.backupDir, targetDir)
        restored = true
      } catch {
        restored = false
      }
    } else {
      await rm(targetDir, { recursive: true, force: true }).catch(() => undefined)
    }
    const message = error instanceof Error ? error.message : String(error)
    const backupNote = overwrite.backupDir
      ? restored
        ? ` Previous contents were restored from ${overwrite.backupDir}.`
        : ` Backup remains available at ${overwrite.backupDir}.`
      : ''
    throw new ScaffoldError(
      `Failed to generate ${targetDir}: ${message}.${backupNote}`,
      error instanceof ScaffoldError ? error.code : 'SCAFFOLD_FAILED',
    )
  }
}

async function writeTargetFile(path: string, content: string): Promise<void> {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, content)
}

async function writeEnvFile(path: string, content: string): Promise<void> {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, content, { mode: 0o600 })
  await chmod(path, 0o600)
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function readTextIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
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
  delete pkg.prepack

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
  if (capability.id === 'storage') {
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
