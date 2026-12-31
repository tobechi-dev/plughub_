import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CliError } from './errors.js'

export interface ProjectBackkitConfig {
  version: string
  installed: Record<string, string>
  createdAt: string
  [key: string]: unknown
}

const METADATA_SHAPE_HINT =
  'backkit.json must be an object with "version" (non-empty string), "installed" (object mapping capability ids to provider ids), and "createdAt" (valid timestamp string). Fix or remove backkit.json and try again.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw invalidMetadata(
      path,
      `could not inspect file: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

function invalidMetadata(rootPath: string, detail: string): CliError {
  return new CliError('INVALID_PROJECT_METADATA', `could not read ${rootPath}: ${detail}`, {
    hint: METADATA_SHAPE_HINT,
  })
}

function validateProjectMetadataShape(
  rootPath: string,
  config: Record<string, unknown>,
): ProjectBackkitConfig {
  if (typeof config.version !== 'string' || config.version.trim() === '') {
    throw invalidMetadata(rootPath, '"version" must be a non-empty string.')
  }
  if (!isRecord(config.installed)) {
    throw invalidMetadata(
      rootPath,
      '"installed" must be an object mapping capability ids to provider ids.',
    )
  }
  for (const [capabilityId, providerId] of Object.entries(config.installed)) {
    if (capabilityId.trim() === '') {
      throw invalidMetadata(rootPath, '"installed" keys must be non-empty capability ids.')
    }
    if (typeof providerId !== 'string' || providerId.trim() === '') {
      throw invalidMetadata(
        rootPath,
        `"installed.${capabilityId}" must be a non-empty provider id string.`,
      )
    }
  }
  if (
    typeof config.createdAt !== 'string' ||
    config.createdAt.trim() === '' ||
    Number.isNaN(Date.parse(config.createdAt))
  ) {
    throw invalidMetadata(rootPath, '"createdAt" must be a valid timestamp string.')
  }
  return config as ProjectBackkitConfig
}

async function readProjectMetadata(
  projectDir: string,
): Promise<{ rootPath: string; config: ProjectBackkitConfig } | null> {
  const rootPath = join(projectDir, 'backkit.json')
  if (!(await pathExists(rootPath))) return null

  let raw: string
  try {
    raw = await readFile(rootPath, 'utf8')
  } catch (error) {
    throw invalidMetadata(
      rootPath,
      `could not read file: ${error instanceof Error ? error.message : String(error)}`,
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw invalidMetadata(rootPath, 'invalid JSON.')
  }

  if (!isRecord(parsed)) {
    throw invalidMetadata(rootPath, 'expected an object.')
  }

  return { rootPath, config: validateProjectMetadataShape(rootPath, parsed) }
}

/** Fail before scaffolding when an existing root metadata file is malformed. */
export async function validateProjectMetadata(projectDir: string): Promise<void> {
  await readProjectMetadata(projectDir)
}

/**
 * Merge capability/provider entries into root `backkit.json`. Existing fields,
 * timestamps, and unrelated installed capabilities are preserved. Set
 * `create` to create a new metadata file when none exists.
 */
export async function mergeProjectMetadata(
  projectDir: string,
  updates: Record<string, string>,
  options: { create?: boolean } = {},
): Promise<boolean> {
  const existing = await readProjectMetadata(projectDir)
  if (!existing) {
    if (!options.create) return false
    const next: ProjectBackkitConfig = {
      version: '1.0.0',
      installed: { ...updates },
      createdAt: new Date().toISOString(),
    }
    await writeFile(join(projectDir, 'backkit.json'), `${JSON.stringify(next, null, 2)}\n`)
    return true
  }

  const { rootPath, config } = existing
  const next: ProjectBackkitConfig = {
    ...config,
    installed: { ...config.installed, ...updates },
  }
  await writeFile(rootPath, `${JSON.stringify(next, null, 2)}\n`)
  return true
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
  return mergeProjectMetadata(projectDir, { [capabilityId]: providerId })
}
