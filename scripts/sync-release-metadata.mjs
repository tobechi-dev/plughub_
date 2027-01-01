import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import semver from 'semver'
import { parse as parseYaml } from 'yaml'
import {
  discoverPublicPackages,
  providerManifestPath,
  readProviderManifestVersion,
  updateProviderManifestVersion,
} from './lib/packages.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
const rootLicense = readFileSync(join(repoRoot, 'LICENSE'))
const errors = []
let licenseUpdates = 0
let versionUpdates = 0

const publicPackages = discoverPublicPackages(repoRoot)
const packagesByName = new Map(publicPackages.map((entry) => [entry.pkg.name, entry]))
const providerPackages = publicPackages.filter((entry) => entry.provider !== undefined)

for (const entry of publicPackages) {
  const target = join(entry.dir, 'LICENSE')
  const current = existsSync(target) ? readFileSync(target) : undefined
  if (current?.equals(rootLicense)) continue

  if (check) {
    errors.push(`${entry.relativeDir}/LICENSE is missing or differs from the root LICENSE`)
  } else {
    writeFileSync(target, rootLicense)
    licenseUpdates += 1
  }
}

for (const entry of providerPackages) {
  const manifestPath = providerManifestPath(entry)
  if (!existsSync(manifestPath)) {
    errors.push(`${entry.relativeDir}/provider.yaml is missing`)
    continue
  }

  const content = readFileSync(manifestPath, 'utf8')
  try {
    const currentVersion = readProviderManifestVersion(content)
    if (currentVersion === entry.pkg.version) continue

    if (check) {
      errors.push(
        `${entry.relativeDir}/provider.yaml version ${currentVersion} does not match package.json version ${entry.pkg.version}`,
      )
    } else {
      writeFileSync(manifestPath, updateProviderManifestVersion(content, entry.pkg.version))
      versionUpdates += 1
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    errors.push(`${entry.relativeDir}/provider.yaml: ${message}`)
  }
}

const BUMP_RANK = { none: 0, patch: 1, minor: 2, major: 3 }

function readPlannedBumps() {
  const changesetDir = join(repoRoot, '.changeset')
  const planned = new Map()
  if (!existsSync(changesetDir)) return planned

  for (const name of readdirSync(changesetDir).sort()) {
    if (!name.endsWith('.md') || name === 'README.md') continue
    const content = readFileSync(join(changesetDir, name), 'utf8')
    const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content)
    if (!match) continue

    let frontmatter
    try {
      frontmatter = parseYaml(match[1])
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push(`.changeset/${name}: invalid frontmatter (${message})`)
      continue
    }
    if (typeof frontmatter !== 'object' || frontmatter === null || Array.isArray(frontmatter)) {
      errors.push(`.changeset/${name}: frontmatter must map packages to bump types`)
      continue
    }

    for (const [packageName, rawType] of Object.entries(frontmatter)) {
      if (typeof rawType !== 'string' || !(rawType in BUMP_RANK)) {
        errors.push(`.changeset/${name}: invalid bump type for ${packageName}`)
        continue
      }
      if (rawType === 'none') continue
      const current = planned.get(packageName)
      if (!current || BUMP_RANK[rawType] > BUMP_RANK[current]) {
        planned.set(packageName, rawType)
      }
    }
  }
  return planned
}

const plannedBumps = readPlannedBumps()

function candidateVersions(packageName) {
  const entry = packagesByName.get(packageName)
  if (!entry) return []
  const versions = [entry.pkg.version]
  const bump = plannedBumps.get(packageName)
  if (bump) {
    const next = semver.inc(entry.pkg.version, bump)
    if (next) versions.push(next)
  }
  return versions
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertOnlyKeys(value, allowed, location) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      errors.push(`${location}: unexpected field "${key}"`)
    }
  }
}

function checkPackageRef(value, location, options = {}) {
  const { plughubOnly = true, workspaceMustExist = true, checkWorkspaceVersion = true } = options
  if (!isPlainObject(value)) {
    errors.push(`${location}: must be an object with name and range`)
    return undefined
  }
  assertOnlyKeys(value, ['name', 'range'], location)
  const { name, range } = value
  if (typeof name !== 'string' || name.trim() === '') {
    errors.push(`${location}.name: must be a non-empty package name`)
  } else {
    if (plughubOnly && !/^@plughub_\/[a-z0-9][a-z0-9-]*$/.test(name)) {
      errors.push(`${location}.name: must be a @plughub_/ package name, received "${name}"`)
    } else if (!plughubOnly && !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) {
      errors.push(`${location}.name: must be a valid npm package name, received "${name}"`)
    }
  }
  if (typeof range !== 'string' || range.trim() === '') {
    errors.push(`${location}.range: must be a non-empty semver range`)
  } else if (semver.validRange(range) === null) {
    errors.push(`${location}.range: "${range}" is not a valid semver range`)
  }

  if (typeof name !== 'string' || typeof range !== 'string') return undefined
  if (!name.startsWith('@plughub_/')) return { name, range }

  const workspacePackage = packagesByName.get(name)
  if (!workspacePackage) {
    if (workspaceMustExist) {
      errors.push(`${location}.name: "${name}" is not a public workspace package`)
    }
    return { name, range }
  }
  if (checkWorkspaceVersion && semver.validRange(range) !== null) {
    const candidates = candidateVersions(name)
    if (!candidates.some((version) => semver.satisfies(version, range))) {
      errors.push(
        `${location}.range: "${range}" is not compatible with workspace ${name} version${
          candidates.length > 1 ? 's' : ''
        } ${candidates.join(' / ')}`,
      )
    }
  }
  return { name, range }
}

function readManifest(path) {
  if (!existsSync(path)) {
    errors.push(`${path}: manifest is missing`)
    return undefined
  }
  try {
    const parsed = parseYaml(readFileSync(path, 'utf8'))
    if (!isPlainObject(parsed)) {
      errors.push(`${path}: manifest must be a YAML object`)
      return undefined
    }
    return parsed
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    errors.push(`${path}: invalid YAML (${message})`)
    return undefined
  }
}

function resolveWorkspaceDependencyRange(entry, dependencyName) {
  const rawRange = entry.pkg.dependencies?.[dependencyName]
  if (typeof rawRange !== 'string' || rawRange.trim() === '') {
    errors.push(
      `${entry.relativeDir}: package.json must declare dependency ${dependencyName} for its canonical package metadata`,
    )
    return undefined
  }
  if (!rawRange.startsWith('workspace:')) {
    return semver.validRange(rawRange) === null ? undefined : rawRange
  }

  const suffix = rawRange.slice('workspace:'.length)
  const dependencyEntry = packagesByName.get(dependencyName)
  if (!dependencyEntry) {
    errors.push(
      `${entry.relativeDir}: dependency ${dependencyName} uses workspace protocol but is not a public workspace package`,
    )
    return undefined
  }
  const dependencyVersion = dependencyEntry.pkg.version
  if (suffix === '*') return dependencyVersion
  if (suffix === '^') return `^${dependencyVersion}`
  if (suffix === '~') return `~${dependencyVersion}`
  if (semver.validRange(suffix) !== null) return suffix
  errors.push(
    `${entry.relativeDir}: dependency ${dependencyName} has unsupported workspace range "${rawRange}"`,
  )
  return undefined
}

function normalizedRange(range) {
  return semver.validRange(range) ?? range
}

const capabilityPackages = new Map()

const registryRoot = join(repoRoot, 'registry')
for (const capabilityEntry of readdirSync(registryRoot, { withFileTypes: true }).sort((a, b) =>
  a.name.localeCompare(b.name),
)) {
  if (!capabilityEntry.isDirectory()) continue
  const capabilityId = capabilityEntry.name
  const capabilityPath = join(registryRoot, capabilityId, 'capability.yaml')
  const capability = readManifest(capabilityPath)
  const location = `registry/${capabilityId}/capability.yaml`

  if (capability) {
    if (capability.packages === undefined) {
      if (capability.id === 'email') {
        errors.push(`${location}: email capability must declare packages metadata`)
      }
    } else if (!isPlainObject(capability.packages)) {
      errors.push(`${location}.packages: must be an object`)
    } else {
      const packages = capability.packages
      assertOnlyKeys(packages, ['canonical', 'integrations'], `${location}.packages`)
      const canonical = checkPackageRef(packages.canonical, `${location}.packages.canonical`)
      const integrations = []
      if (packages.integrations !== undefined) {
        if (!Array.isArray(packages.integrations)) {
          errors.push(`${location}.packages.integrations: must be an array`)
        } else {
          const seenIntegrationIds = new Set()
          packages.integrations.forEach((integration, index) => {
            const integrationLocation = `${location}.packages.integrations[${index}]`
            if (!isPlainObject(integration)) {
              errors.push(`${integrationLocation}: must be an object`)
              return
            }
            assertOnlyKeys(
              integration,
              ['id', 'mode', 'package', 'optional', 'hostDependencies'],
              integrationLocation,
            )
            if (typeof integration.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(integration.id)) {
              errors.push(`${integrationLocation}.id: must be a lowercase identifier`)
            } else if (seenIntegrationIds.has(integration.id)) {
              errors.push(`${integrationLocation}.id: duplicate integration id "${integration.id}"`)
            } else {
              seenIntegrationIds.add(integration.id)
            }
            if (integration.mode !== 'http') {
              errors.push(`${integrationLocation}.mode: only "http" is supported`)
            }
            const integrationPackageRef = checkPackageRef(
              integration.package,
              `${integrationLocation}.package`,
            )
            if (integrationPackageRef) integrations.push(integrationPackageRef)
            if (integration.optional !== undefined && typeof integration.optional !== 'boolean') {
              errors.push(`${integrationLocation}.optional: must be a boolean`)
            }
            if (integration.hostDependencies !== undefined) {
              if (!Array.isArray(integration.hostDependencies)) {
                errors.push(`${integrationLocation}.hostDependencies: must be an array`)
              } else {
                const seenHostDependencies = new Set()
                integration.hostDependencies.forEach((dependency, dependencyIndex) => {
                  const depLocation = `${integrationLocation}.hostDependencies[${dependencyIndex}]`
                  const ref = checkPackageRef(dependency, depLocation, {
                    plughubOnly: false,
                    workspaceMustExist: false,
                  })
                  if (ref) {
                    if (seenHostDependencies.has(ref.name)) {
                      errors.push(`${depLocation}.name: duplicate host dependency "${ref.name}"`)
                    }
                    seenHostDependencies.add(ref.name)
                  }
                })
              }
            }
          })
        }
      }
      if (canonical) {
        for (const integration of integrations) {
          const integrationEntry = packagesByName.get(integration.name)
          if (!integrationEntry) {
            errors.push(
              `${location}.packages.integrations: package ${integration.name} is not a public workspace package`,
            )
            continue
          }
          const dependencyRange = resolveWorkspaceDependencyRange(integrationEntry, canonical.name)
          if (dependencyRange === undefined) {
            errors.push(
              `${location}.packages.integrations: package ${integration.name} must depend on canonical package ${canonical.name}`,
            )
            continue
          }
          if (
            semver.validRange(dependencyRange) !== null &&
            semver.validRange(canonical.range) !== null &&
            normalizedRange(dependencyRange) !== normalizedRange(canonical.range)
          ) {
            errors.push(
              `${location}.packages.integrations: package ${integration.name} depends on ${canonical.name} "${dependencyRange}" but capability canonical range is "${canonical.range}"`,
            )
          }
        }
      }
      capabilityPackages.set(capabilityId, { canonical, location, integrations })
    }
  }
}

for (const entry of providerPackages) {
  const manifestPath = providerManifestPath(entry)
  const manifest = readManifest(manifestPath)
  if (!manifest) continue
  const location = `${entry.relativeDir}/provider.yaml`
  if (!isPlainObject(manifest)) continue

  if (manifest.packages === undefined) {
    if (manifest.capability === 'email') {
      errors.push(`${location}: email providers must declare packages metadata`)
    }
    continue
  }
  if (!isPlainObject(manifest.packages)) {
    errors.push(`${location}.packages: must be an object`)
    continue
  }
  const packages = manifest.packages
  assertOnlyKeys(packages, ['provider', 'canonical'], `${location}.packages`)
  const providerRef = checkPackageRef(packages.provider, `${location}.packages.provider`, {
    checkWorkspaceVersion: false,
  })
  const canonicalRef = checkPackageRef(packages.canonical, `${location}.packages.canonical`)

  if (providerRef) {
    if (providerRef.name !== entry.pkg.name) {
      errors.push(
        `${location}.packages.provider.name: "${providerRef.name}" does not match package.json name "${entry.pkg.name}"`,
      )
    } else {
      const candidates = candidateVersions(providerRef.name)
      if (
        semver.validRange(providerRef.range) !== null &&
        !candidates.some((version) => semver.satisfies(version, providerRef.range))
      ) {
        errors.push(
          `${location}.packages.provider.range: "${providerRef.range}" is not compatible with ${providerRef.name} version${
            candidates.length > 1 ? 's' : ''
          } ${candidates.join(' / ')}`,
        )
      }
    }
  }

  if (canonicalRef) {
    const capability = capabilityPackages.get(manifest.capability)
    if (capability?.canonical && capability.canonical.name !== canonicalRef.name) {
      errors.push(
        `${location}.packages.canonical.name: "${canonicalRef.name}" does not match capability canonical package "${capability.canonical.name}"`,
      )
    } else if (
      capability?.canonical &&
      semver.validRange(capability.canonical.range) !== null &&
      semver.validRange(canonicalRef.range) !== null &&
      normalizedRange(capability.canonical.range) !== normalizedRange(canonicalRef.range)
    ) {
      errors.push(
        `${location}.packages.canonical.range: "${canonicalRef.range}" does not match capability canonical range "${capability.canonical.range}"`,
      )
    }
    const resolvedDependencyRange = resolveWorkspaceDependencyRange(entry, canonicalRef.name)
    if (
      resolvedDependencyRange !== undefined &&
      semver.validRange(canonicalRef.range) !== null &&
      semver.validRange(resolvedDependencyRange) !== null &&
      normalizedRange(canonicalRef.range) !== normalizedRange(resolvedDependencyRange)
    ) {
      errors.push(
        `${location}.packages.canonical.range: "${canonicalRef.range}" does not match declared ${canonicalRef.name} dependency range "${resolvedDependencyRange}" from package.json`,
      )
    }
  }
}

if (errors.length > 0) {
  console.error(`Release metadata check failed:\n${errors.map((error) => `- ${error}`).join('\n')}`)
  process.exit(1)
}

if (check) {
  console.log(
    `Release metadata is in sync for ${publicPackages.length} public packages and ${providerPackages.length} provider manifests.`,
  )
} else {
  console.log(
    `Synced ${licenseUpdates} LICENSE file(s) and ${versionUpdates} provider manifest version(s).`,
  )
}
