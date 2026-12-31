import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  mergeProjectMetadata,
  updateProjectMetadata,
  validateProjectMetadata,
} from '../src/lib/metadata.js'

let tmp: string

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-meta-'))
})

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

describe('updateProjectMetadata', () => {
  it('does nothing when no root backkit.json exists', async () => {
    await expect(updateProjectMetadata(tmp, 'email', 'smtp')).resolves.toBe(false)
  })

  it('updates the installed provider and preserves other fields', async () => {
    const rootPath = join(tmp, 'backkit.json')
    await writeFile(
      rootPath,
      JSON.stringify({
        version: '1.0.0',
        installed: { email: 'resend' },
        createdAt: '2026-01-01T00:00:00.000Z',
        custom: true,
      }),
    )

    await expect(updateProjectMetadata(tmp, 'email', 'smtp')).resolves.toBe(true)
    const updated = JSON.parse(await readFile(rootPath, 'utf8')) as Record<string, unknown>
    expect(updated.installed).toEqual({ email: 'smtp' })
    expect(updated.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(updated.version).toBe('1.0.0')
    expect(updated.custom).toBe(true)

    await updateProjectMetadata(tmp, 'storage', 's3')
    const next = JSON.parse(await readFile(rootPath, 'utf8')) as Record<string, unknown>
    expect(next.installed).toEqual({ email: 'smtp', storage: 's3' })
  })

  it('reports malformed root metadata clearly', async () => {
    await writeFile(join(tmp, 'backkit.json'), '{not json')

    await expect(updateProjectMetadata(tmp, 'email', 'smtp')).rejects.toMatchObject({
      code: 'INVALID_PROJECT_METADATA',
    })
  })

  it('rejects malformed metadata shapes without silently repairing or rewriting them', async () => {
    const rootPath = join(tmp, 'backkit.json')
    const malformedShapes: unknown[] = [
      [],
      'not an object',
      null,
      { version: 123, installed: {}, createdAt: '2026-01-01T00:00:00.000Z', extra: 'keep' },
      { version: '   ', installed: {}, createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: 'oops', createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: [], createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: null, createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: { email: 123 }, createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: { email: '  ' }, createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: {}, createdAt: false },
      { version: '1.0.0', installed: {}, createdAt: '' },
      { version: '1.0.0', installed: {}, createdAt: 'not-a-timestamp' },
      { version: '1.0.0', installed: { ' ': 'smtp' }, createdAt: '2026-01-01T00:00:00.000Z' },
      { version: '1.0.0', installed: { '': 'smtp' }, createdAt: '2026-01-01T00:00:00.000Z' },
    ]

    for (const malformed of malformedShapes) {
      const contents = `${JSON.stringify(malformed)}\n`
      await writeFile(rootPath, contents)

      for (const operation of [
        () => validateProjectMetadata(tmp),
        () => updateProjectMetadata(tmp, 'email', 'smtp'),
        () => mergeProjectMetadata(tmp, { email: 'smtp' }, { create: true }),
      ]) {
        const error = await operation().catch((caught: unknown) => caught)
        expect(error).toMatchObject({ name: 'CliError', code: 'INVALID_PROJECT_METADATA' })
        expect((error as { hint?: string }).hint).toContain('backkit.json')
        expect(await readFile(rootPath, 'utf8')).toBe(contents)
      }
    }
  })

  it('surfaces non-ENOENT filesystem errors instead of treating metadata as absent', async () => {
    const filePath = join(tmp, 'not-a-directory')
    await writeFile(filePath, 'not a directory\n')

    for (const operation of [
      () => validateProjectMetadata(filePath),
      () => updateProjectMetadata(filePath, 'email', 'smtp'),
      () => mergeProjectMetadata(filePath, { email: 'smtp' }, { create: true }),
    ]) {
      const error = await operation().catch((caught: unknown) => caught)
      expect(error).toMatchObject({ name: 'CliError', code: 'INVALID_PROJECT_METADATA' })
      expect((error as { hint?: string }).hint).toContain('backkit.json')
    }
  })

  it('accepts valid metadata without modifying other fields', async () => {
    const rootPath = join(tmp, 'backkit.json')
    const contents = `${JSON.stringify({
      version: '2.0.0',
      installed: { email: 'resend', storage: 's3' },
      createdAt: '2026-01-01T00:00:00.000Z',
      custom: { keep: true },
    })}\n`
    await writeFile(rootPath, contents)

    await expect(validateProjectMetadata(tmp)).resolves.toBeUndefined()
    expect(await readFile(rootPath, 'utf8')).toBe(contents)
  })

  it('creates root metadata without clobbering and merges new installed capabilities', async () => {
    const rootPath = join(tmp, 'backkit.json')

    await expect(mergeProjectMetadata(tmp, {}, { create: true })).resolves.toBe(true)
    await expect(validateProjectMetadata(tmp)).resolves.toBeUndefined()
    const created = JSON.parse(await readFile(rootPath, 'utf8')) as Record<string, unknown>
    expect(created.version).toBe('1.0.0')
    expect(created.installed).toEqual({})
    expect(created.createdAt).toEqual(expect.any(String))
    expect(Number.isNaN(Date.parse(created.createdAt as string))).toBe(false)

    await writeFile(
      rootPath,
      `${JSON.stringify({
        version: '3.0.0',
        installed: { storage: 's3' },
        createdAt: '2026-01-01T00:00:00.000Z',
        custom: 'keep',
      })}\n`,
    )
    await expect(mergeProjectMetadata(tmp, { email: 'smtp' }, { create: true })).resolves.toBe(true)
    const merged = JSON.parse(await readFile(rootPath, 'utf8')) as Record<string, unknown>
    expect(merged.version).toBe('3.0.0')
    expect(merged.installed).toEqual({ storage: 's3', email: 'smtp' })
    expect(merged.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(merged.custom).toBe('keep')
  })
})
