import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const promptState = vi.hoisted(() => ({
  selectedCapabilities: [] as string[],
  confirmResult: false,
  cancel: vi.fn(),
  confirm: vi.fn(),
  intro: vi.fn(),
  isCancel: vi.fn(() => false),
  log: {
    error: vi.fn(),
    info: vi.fn(),
    step: vi.fn(),
  },
  multiselect: vi.fn(),
  outro: vi.fn(),
  select: vi.fn(),
}))

vi.mock('@clack/prompts', () => ({
  cancel: promptState.cancel,
  confirm: promptState.confirm,
  intro: promptState.intro,
  isCancel: promptState.isCancel,
  log: promptState.log,
  multiselect: promptState.multiselect,
  outro: promptState.outro,
  select: promptState.select,
}))

vi.mock('../src/lib/terminal.js', () => ({
  isInteractiveTerminal: () => true,
}))

import { runInit } from '../src/commands/init.js'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const registryRoot = join(repoRoot, 'registry')

let tmp: string
let previousRegistry: string | undefined
let cwdSpy: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'plughub-init-'))
  previousRegistry = process.env.BACKKIT_REGISTRY
  process.env.BACKKIT_REGISTRY = registryRoot
  cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmp)

  promptState.selectedCapabilities = ['storage']
  promptState.confirmResult = false
  promptState.cancel.mockClear()
  promptState.confirm.mockReset()
  promptState.confirm.mockImplementation(async () => promptState.confirmResult)
  promptState.intro.mockClear()
  promptState.isCancel.mockClear()
  promptState.isCancel.mockReturnValue(false)
  promptState.log.error.mockClear()
  promptState.log.info.mockClear()
  promptState.log.step.mockClear()
  promptState.multiselect.mockReset()
  promptState.multiselect.mockImplementation(async () => promptState.selectedCapabilities)
  promptState.outro.mockClear()
  promptState.select.mockReset()
})

afterEach(async () => {
  cwdSpy.mockRestore()
  if (previousRegistry === undefined) delete process.env.BACKKIT_REGISTRY
  else process.env.BACKKIT_REGISTRY = previousRegistry
  await rm(tmp, { recursive: true, force: true })
})

describe('init metadata handling', () => {
  it('merges installed capabilities into existing root metadata without overwriting fields', async () => {
    const rootPath = join(tmp, 'backkit.json')
    await writeFile(
      rootPath,
      `${JSON.stringify(
        {
          version: '2.5.0',
          installed: { email: 'resend' },
          createdAt: '2026-01-01T00:00:00.000Z',
          custom: 'keep',
        },
        null,
        2,
      )}\n`,
    )

    await runInit()

    const merged = JSON.parse(await readFile(rootPath, 'utf8')) as Record<string, unknown>
    expect(merged.version).toBe('2.5.0')
    expect(merged.installed).toEqual({ email: 'resend', storage: 's3' })
    expect(merged.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(merged.custom).toBe('keep')
    expect(promptState.multiselect).toHaveBeenCalledTimes(1)
    await expect(readFile(join(tmp, 'backend', 'storage', '.env'), 'utf8')).resolves.toContain(
      'S3_ENDPOINT=',
    )
    expect(promptState.outro).toHaveBeenCalledWith(expect.stringContaining('Success'))
  })

  it('fails malformed root metadata before prompting or scaffolding', async () => {
    const rootPath = join(tmp, 'backkit.json')
    const contents = `${JSON.stringify({
      version: 123,
      installed: 'oops',
      createdAt: false,
      extra: 'keep',
    })}\n`
    await writeFile(rootPath, contents)

    const error = await runInit().catch((caught: unknown) => caught)

    expect(error).toMatchObject({ name: 'CliError', code: 'INVALID_PROJECT_METADATA' })
    expect((error as { hint?: string }).hint).toContain('backkit.json')
    expect(promptState.multiselect).not.toHaveBeenCalled()
    expect(await readFile(rootPath, 'utf8')).toBe(contents)
    await expect(readFile(join(tmp, 'backend', 'storage', '.env'))).rejects.toThrow()
  })
})
