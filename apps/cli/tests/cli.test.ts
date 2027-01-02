import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const cliRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = join(cliRoot, '..', '..')
const cliEntry = join(cliRoot, 'src', 'index.ts')
const tsxCli = join(cliRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const TEST_TIMEOUT = 60_000
const registryRoot = join(repoRoot, 'registry')

let tmp: string

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-cli-e2e-'))
})

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

function runCli(
  args: string[],
  options: { cwd?: string; env?: Record<string, string | undefined> } = {},
) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    BACKKIT_REGISTRY: registryRoot,
    NO_COLOR: '1',
    ...options.env,
  }
  if (env.BACKKIT_REGISTRY === undefined) delete env.BACKKIT_REGISTRY

  return spawnSync(process.execPath, [tsxCli, cliEntry, ...args], {
    cwd: options.cwd ?? tmp,
    env,
    input: '',
    encoding: 'utf8',
    timeout: 30_000,
  })
}

describe('backkit CLI', () => {
  it(
    'prints the package version',
    async () => {
      const result = runCli(['--version'])
      expect(result.status).toBe(0)

      const pkg = JSON.parse(await readFile(join(cliRoot, 'package.json'), 'utf8')) as {
        version: string
      }
      expect(result.stdout.trim()).toBe(pkg.version)
    },
    TEST_TIMEOUT,
  )

  it(
    'rejects non-TTY init before creating any files',
    async () => {
      const result = runCli(['init'])
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('requires an interactive terminal')
      expect(result.stderr).toContain('backkit add')

      expect(existsSync(join(tmp, 'backend'))).toBe(false)
      expect(existsSync(join(tmp, 'backkit.json'))).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'rejects non-TTY add without --no-install/--json before creating files',
    async () => {
      const result = runCli(['add', 'email', '--provider', 'resend'])
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('non-interactive shell')
      expect(result.stderr).toContain('--no-install')

      expect(existsSync(join(tmp, 'backend'))).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'supports non-TTY add --json without installing',
    async () => {
      const project = join(tmp, 'project')
      await mkdir(project, { recursive: true })
      await writeFile(join(project, 'package-lock.json'), '{}')

      const result = runCli(['add', 'email', '--provider', 'resend', '--json'], { cwd: project })
      expect(result.status).toBe(0)

      const output = JSON.parse(result.stdout) as {
        targetDir: string
        filesCopied: string[]
        dependencies: string[]
      }
      expect(output.targetDir).toBe(join(project, 'backend', 'email'))
      expect(output.filesCopied).toContain('backend/email/package.json')
      expect(output.dependencies.length).toBeGreaterThan(0)
      expect(existsSync(join(output.targetDir, 'tests', 'smoke.test.ts'))).toBe(true)
      expect(existsSync(join(output.targetDir, 'node_modules'))).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'prints package-manager-appropriate commands detected up the tree',
    async () => {
      const project = join(tmp, 'npm-project')
      const nested = join(project, 'apps', 'web')
      await mkdir(nested, { recursive: true })
      await writeFile(join(project, 'package-lock.json'), '{}')

      const result = runCli(['add', 'email', '--provider', 'resend', '--http', '--no-install'], {
        cwd: nested,
      })
      expect(result.status).toBe(0)
      expect(result.stdout).toContain('npm install')
      expect(result.stdout).toContain('npm run dev')
      expect(result.stdout).not.toContain('pnpm')
      expect(existsSync(join(nested, 'backend', 'email', '.env'))).toBe(true)
    },
    TEST_TIMEOUT,
  )

  it(
    'prints library-only instructions for S3',
    async () => {
      const result = runCli(['add', 'storage', '--provider', 's3', '--no-install'])
      expect(result.status).toBe(0)
      expect(result.stdout).toContain('src/index.js')
      expect(result.stdout).toContain('README.md')
      expect(result.stdout).not.toContain('Start the provider')
      expect(result.stdout).not.toMatch(/\bp?npm (?:run )?dev\b/)
    },
    TEST_TIMEOUT,
  )

  it(
    'emits structured JSON errors and non-zero exits for JSON error paths',
    () => {
      const unknownProvider = runCli(['add', 'email', '--provider', 'nope', '--json'])
      expect(unknownProvider.status).toBe(1)
      expect(unknownProvider.stdout).toBe('')
      const providerError = JSON.parse(unknownProvider.stderr) as {
        error: { code: string; message: string; details?: { available?: string[] } }
      }
      expect(providerError.error.code).toBe('UNKNOWN_PROVIDER')
      expect(providerError.error.message).toContain('nope')
      expect(providerError.error.details?.available).toEqual(['resend', 'smtp'])

      const missingArgument = runCli(['add', '--provider', 'resend', '--json'])
      expect(missingArgument.status).toBe(1)
      const argumentError = JSON.parse(missingArgument.stderr) as { error: { code: string } }
      expect(argumentError.error.code).toBe('INVALID_ARGUMENT')

      const invalidRegistry = runCli(['list', '--json'], {
        env: { BACKKIT_REGISTRY: join(tmp, 'missing-registry') },
      })
      expect(invalidRegistry.status).toBe(1)
      const registryError = JSON.parse(invalidRegistry.stderr) as { error: { code: string } }
      expect(registryError.error.code).toBe('INVALID_REGISTRY')
    },
    TEST_TIMEOUT,
  )

  it(
    'fails before scaffolding when root metadata has a malformed shape',
    async () => {
      const rootConfigPath = join(tmp, 'backkit.json')
      const contents = `${JSON.stringify(
        { version: 123, installed: 'oops', createdAt: false, extra: 'keep' },
        null,
        2,
      )}\n`
      await writeFile(rootConfigPath, contents)

      const result = runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'])
      expect(result.status).toBe(1)
      const error = JSON.parse(result.stderr) as {
        error: { code: string; hint?: string }
      }
      expect(error.error.code).toBe('INVALID_PROJECT_METADATA')
      expect(error.error.hint).toContain('backkit.json')
      expect(await readFile(rootConfigPath, 'utf8')).toBe(contents)
      expect(existsSync(join(tmp, 'backend'))).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'returns TARGET_EXISTS as JSON when the target exists and --force is absent',
    () => {
      expect(runCli(['add', 'email', '--provider', 'resend', '--json']).status).toBe(0)

      const second = runCli(['add', 'email', '--provider', 'resend', '--json'])
      expect(second.status).toBe(1)
      const error = JSON.parse(second.stderr) as { error: { code: string } }
      expect(error.error.code).toBe('TARGET_EXISTS')
    },
    TEST_TIMEOUT,
  )

  it(
    'cleans stale files, refreshes .env, and updates root metadata on --force provider switch',
    async () => {
      const rootConfigPath = join(tmp, 'backkit.json')
      await writeFile(
        rootConfigPath,
        `${JSON.stringify(
          {
            version: '1.0.0',
            installed: { email: 'resend' },
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          null,
          2,
        )}\n`,
      )

      expect(runCli(['add', 'email', '--provider', 'resend', '--no-install']).status).toBe(0)
      const targetDir = join(tmp, 'backend', 'email')
      await writeFile(join(targetDir, '.env'), 'RESEND_API_KEY=user-configured-key\n')

      const switched = runCli(['add', 'email', '--provider', 'smtp', '--force', '--json'])
      expect(switched.status).toBe(0)
      const result = JSON.parse(switched.stdout) as {
        filesCopied: string[]
        backupDir?: string
      }
      expect(result.filesCopied).toContain('backend/email/backkit.json')
      expect(result.filesCopied.some((entry) => entry.endsWith('.env.bak'))).toBe(true)
      expect(result.backupDir).toBeDefined()
      expect(existsSync(result.backupDir as string)).toBe(true)

      expect(existsSync(join(targetDir, 'src', 'transports', 'resend.ts'))).toBe(false)
      expect(existsSync(join(targetDir, 'src', 'transports', 'nodemailer.ts'))).toBe(false)
      expect(existsSync(join(targetDir, 'src', 'email.ts'))).toBe(true)

      const env = await readFile(join(targetDir, '.env'), 'utf8')
      expect(env).toContain('SMTP_HOST=replace-me')
      expect(env).not.toContain('RESEND_API_KEY')

      const envBackup = await readFile(join(targetDir, '.env.bak'), 'utf8')
      expect(envBackup).toBe('RESEND_API_KEY=user-configured-key\n')

      const providerMeta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as {
        provider: string
      }
      expect(providerMeta.provider).toBe('smtp')

      const rootConfig = JSON.parse(await readFile(rootConfigPath, 'utf8')) as {
        installed: Record<string, string>
        createdAt: string
      }
      expect(rootConfig.installed).toEqual({ email: 'smtp' })
      expect(rootConfig.createdAt).toBe('2026-01-01T00:00:00.000Z')
    },
    TEST_TIMEOUT,
  )

  const canSimulateReadOnlyFile = typeof process.getuid !== 'function' || process.getuid() !== 0

  it.skipIf(!canSimulateReadOnlyFile)(
    'rolls back a forced target update when root metadata cannot be written',
    async () => {
      const rootConfigPath = join(tmp, 'backkit.json')
      const originalRoot = `${JSON.stringify(
        {
          version: '1.0.0',
          installed: { email: 'resend' },
          createdAt: '2026-01-01T00:00:00.000Z',
          custom: 'keep',
        },
        null,
        2,
      )}\n`
      await writeFile(rootConfigPath, originalRoot)

      expect(
        runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json']).status,
      ).toBe(0)
      const targetDir = join(tmp, 'backend', 'email')
      const userFile = join(targetDir, 'custom-user-file.txt')
      const userEnv = 'RESEND_API_KEY=user-configured-key\n'
      await writeFile(userFile, 'keep this user file\n')
      await writeFile(join(targetDir, '.env'), userEnv)

      await chmod(rootConfigPath, 0o444)
      let failed: ReturnType<typeof runCli>
      try {
        failed = runCli(['add', 'email', '--provider', 'smtp', '--force', '--no-install', '--json'])
      } finally {
        await chmod(rootConfigPath, 0o644)
      }

      expect(failed.status).toBe(1)
      expect(failed.stdout).toBe('')
      const error = JSON.parse(failed.stderr) as {
        error: { code: string; message: string; hint?: string }
      }
      expect(error.error.code).toBe('METADATA_WRITE_FAILED')
      expect(error.error.message).toContain('root backkit.json')
      expect(error.error.hint).toContain('re-run')

      expect(await readFile(rootConfigPath, 'utf8')).toBe(originalRoot)
      const targetMeta = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as {
        provider: string
      }
      expect(targetMeta.provider).toBe('resend')
      expect(await readFile(join(targetDir, '.env'), 'utf8')).toBe(userEnv)
      expect(await readFile(userFile, 'utf8')).toBe('keep this user file\n')
      await expect(readFile(join(targetDir, '.env.bak'), 'utf8')).rejects.toThrow()

      const backups = (await readdir(join(tmp, 'backend'))).filter((entry) =>
        entry.startsWith('email.backup-'),
      )
      expect(backups).toHaveLength(1)
      expect(await readFile(join(tmp, 'backend', backups[0], 'custom-user-file.txt'), 'utf8')).toBe(
        'keep this user file\n',
      )

      const retried = runCli([
        'add',
        'email',
        '--provider',
        'smtp',
        '--force',
        '--no-install',
        '--json',
      ])
      expect(retried.status).toBe(0)
      expect(
        (
          JSON.parse(await readFile(rootConfigPath, 'utf8')) as {
            installed: Record<string, string>
          }
        ).installed,
      ).toEqual({ email: 'smtp' })
      expect(
        (
          JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8')) as {
            provider: string
          }
        ).provider,
      ).toBe('smtp')
    },
    TEST_TIMEOUT,
  )

  it.skipIf(!canSimulateReadOnlyFile)(
    'removes a newly generated target when root metadata cannot be written',
    async () => {
      const rootConfigPath = join(tmp, 'backkit.json')
      const originalRoot = `${JSON.stringify(
        {
          version: '1.0.0',
          installed: { storage: 's3' },
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        null,
        2,
      )}\n`
      await writeFile(rootConfigPath, originalRoot)

      await chmod(rootConfigPath, 0o444)
      let failed: ReturnType<typeof runCli>
      try {
        failed = runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'])
      } finally {
        await chmod(rootConfigPath, 0o644)
      }

      expect(failed.status).toBe(1)
      expect(failed.stdout).toBe('')
      const error = JSON.parse(failed.stderr) as { error: { code: string; message: string } }
      expect(error.error.code).toBe('METADATA_WRITE_FAILED')
      expect(error.error.message).toContain('Removed the newly generated target')
      expect(await readFile(rootConfigPath, 'utf8')).toBe(originalRoot)
      expect(existsSync(join(tmp, 'backend', 'email'))).toBe(false)
      expect(
        (await readdir(join(tmp, 'backend'))).filter((entry) => entry.includes('.backup-')),
      ).toEqual([])

      const retried = runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'])
      expect(retried.status).toBe(0)
      expect(
        (
          JSON.parse(await readFile(rootConfigPath, 'utf8')) as {
            installed: Record<string, string>
          }
        ).installed,
      ).toEqual({ storage: 's3', email: 'resend' })
      expect(existsSync(join(tmp, 'backend', 'email', 'src', 'email.ts'))).toBe(true)
    },
    TEST_TIMEOUT,
  )
})
