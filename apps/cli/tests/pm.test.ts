import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { detectPackageManager, runScriptCommand } from '../src/lib/pm.js'

let tmp: string

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-pm-'))
})

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

describe('detectPackageManager', () => {
  it.each([
    ['pnpm', 'pnpm-lock.yaml'],
    ['npm', 'package-lock.json'],
    ['yarn', 'yarn.lock'],
    ['bun', 'bun.lockb'],
    ['bun', 'bun.lock'],
  ] as const)(
    'detects %s from a lockfile in an ancestor directory (%s)',
    async (expected, lockfile) => {
      await writeFile(join(tmp, lockfile), '')
      const nested = join(tmp, 'packages', 'app', 'src')
      await mkdir(nested, { recursive: true })

      await expect(detectPackageManager(nested)).resolves.toBe(expected)
    },
  )

  it('prefers the nearest ancestor lockfile', async () => {
    await writeFile(join(tmp, 'pnpm-lock.yaml'), '')
    const child = join(tmp, 'child')
    await mkdir(child, { recursive: true })
    await writeFile(join(child, 'package-lock.json'), '')

    await expect(detectPackageManager(join(child, 'nested'))).resolves.toBe('npm')
  })

  it('falls back to npm when no lockfile exists', async () => {
    await expect(detectPackageManager(join(tmp, 'empty'))).resolves.toBe('npm')
  })
})

describe('runScriptCommand', () => {
  it('builds package-manager-appropriate script commands', () => {
    expect(runScriptCommand('pnpm', 'dev')).toBe('pnpm dev')
    expect(runScriptCommand('npm', 'dev')).toBe('npm run dev')
    expect(runScriptCommand('yarn', 'dev')).toBe('yarn dev')
    expect(runScriptCommand('bun', 'dev')).toBe('bun run dev')
  })
})
