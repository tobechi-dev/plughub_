import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CliError } from './errors.js'

export interface ProjectBackkitConfig {
  version: string
  installed: Record<string, string>
  createdAt: string
  [key: string]: unknown
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function readProjectMetadata(
  projectDir: string,
): Promise<{ rootPath: string; config: Record<string, unknown> } | null> {
  const rootPath = join(projectDir, 'backkit.json')
  if (!(await pathExists(rootPath))) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(await readFile(rootPath, 'utf8'))
  } catch {
    throw new CliError('INVALID_PROJECT_METADATA', `could not read ${rootPath}: invalid JSON.`, {
      hint: 'Fix or remove backkit.json and try again.',
    })
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new CliError(
      'INVALID_PROJECT_METADATA',
      `could not read ${rootPath}: expected an object.`,
      {
        hint: 'Fix or remove backkit.json and try again.',
      },
    )
  }

  return { rootPath, config: parsed as Record<string, unknown> }
}

/** Fail before scaffolding when an existing root metadata file is malformed. */
export async function validateProjectMetadata(projectDir: string): Promise<void> {
  await readProjectMetadata(projectDir)
}

/**
 * Update an existing root `backkit.json` when `add` changes the installed
 * capability/provider map. Returns true when the file was updated.
 */
export async function updateProjectMetadata(
  projectDir: string,
  capabilityId: string,
  providerId: string,
): Promise<boolean> {
  const existing = await readProjectMetadata(projectDir)
  if (!existing) return false

  const { rootPath, config } = existing
  const installed =
    typeof config.installed === 'object' &&
    config.installed !== null &&
    !Array.isArray(config.installed)
      ? { ...(config.installed as Record<string, string>) }
      : {}
  installed[capabilityId] = providerId

  const next: ProjectBackkitConfig = {
    ...config,
    version: typeof config.version === 'string' ? config.version : '1.0.0',
    installed,
    createdAt: typeof config.createdAt === 'string' ? config.createdAt : new Date().toISOString(),
  }

  await writeFile(rootPath, `${JSON.stringify(next, null, 2)}\n`)
  return true
}
