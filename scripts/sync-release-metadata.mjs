import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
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
