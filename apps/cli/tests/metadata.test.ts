import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { updateProjectMetadata } from '../src/lib/metadata.js'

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
})
