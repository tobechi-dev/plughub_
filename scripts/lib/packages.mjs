import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function readPackageJson(dir) {
  const path = join(dir, 'package.json')
  if (!existsSync(path)) return undefined
  return JSON.parse(readFileSync(path, 'utf8'))
}

function readDirents(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    return []
  }
}

export function discoverPublicPackages(repoRoot) {
  const candidates = []

  for (const entry of readDirents(join(repoRoot, 'packages'))) {
    if (entry.isDirectory()) candidates.push(join(repoRoot, 'packages', entry.name))
  }
  for (const entry of readDirents(join(repoRoot, 'apps'))) {
    if (entry.isDirectory()) candidates.push(join(repoRoot, 'apps', entry.name))
  }
  for (const capability of readDirents(join(repoRoot, 'registry'))) {
    if (!capability.isDirectory()) continue
    const providersDir = join(repoRoot, 'registry', capability.name, 'providers')
    for (const provider of readDirents(providersDir)) {
      if (provider.isDirectory()) candidates.push(join(providersDir, provider.name))
    }
  }

  const publicPackages = []
  for (const dir of candidates) {
    const pkg = readPackageJson(dir)
    if (!pkg || pkg.private === true) continue
    const relativeDir = dir
      .slice(repoRoot.length + 1)
      .split('\\')
      .join('/')
    const providerMatch = /^registry\/([^/]+)\/providers\/([^/]+)$/.exec(relativeDir)
    publicPackages.push({
      dir,
      relativeDir,
      pkg,
      capability: providerMatch?.[1],
      provider: providerMatch?.[2],
    })
  }
  return publicPackages
}

export function providerManifestPath(entry) {
  return join(entry.dir, 'provider.yaml')
}

export function readProviderManifestVersion(content) {
  const match = /^version:[ \t]*(\S+)[ \t]*$/m.exec(content)
  if (!match?.[1]) {
    throw new Error('missing version field')
  }
  return match[1]
}

export function updateProviderManifestVersion(content, version) {
  const pattern = /^version:[ \t]*\S+[ \t]*$/m
  if (!pattern.test(content)) {
    throw new Error('missing version field')
  }
  return content.replace(pattern, `version: ${version}`)
}
