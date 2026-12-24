import { relative } from 'node:path'
import type { ProviderManifest } from '@plughub_/core'
import type { PackageManager } from './pm.js'
import { runScriptCommand } from './pm.js'
import type { CapabilitySummary } from './registry.js'
import type { ScaffoldResult } from './scaffold.js'

export interface SetupGuidanceOptions {
  capability: CapabilitySummary
  provider: ProviderManifest
  result: ScaffoldResult
  didInstall: boolean
  packageManager: PackageManager
  cwd?: string
}

export function formatSetupGuidance(options: SetupGuidanceOptions): string {
  const { capability, provider, result, didInstall, packageManager, cwd = process.cwd() } = options

  const relativeTarget = relative(cwd, result.targetDir).replaceAll('\\', '/')
  const displayTarget = relativeTarget.startsWith('.') ? relativeTarget : `./${relativeTarget}`
  const configEntries = Object.entries(provider.config)
  const lines: string[] = []

  lines.push(`\n\n✨ Added ${capability.manifest.id} (${provider.id}) to ${displayTarget}`)
  lines.push('────────────────────────────────────────────────────────')
  lines.push('')

  let step = 1

  if (!didInstall && result.dependencies.length > 0) {
    lines.push(`  ${step}. Install dependencies in ${displayTarget}:`)
    lines.push('')
    lines.push(`       cd ${displayTarget} && ${packageManager} install`)
    lines.push('')
    step++
  }

  if (configEntries.length > 0) {
    lines.push(`  ${step}. Set required environment variables in ${displayTarget}/.env:`)
    lines.push('')
    for (const [key, field] of configEntries) {
      const tags: string[] = [field.type]
      if (field.type === 'string' && field.secret) tags.push('secret')
      if (field.required === false) tags.push('optional')
      lines.push(`       ${key.padEnd(20)} ${tags.join(', ')}`)
    }
    lines.push('')
    step++
  }

  if (provider.deploy?.type === 'none') {
    lines.push(`  ${step}. Use the ${capability.manifest.id} service in your app:`)
    lines.push('')
    if (capability.manifest.id === 'storage') {
      lines.push(
        `       import { createStorageService, loadConfig } from '${displayTarget}/src/index.js'`,
      )
      lines.push('       const storage = createStorageService(loadConfig())')
    } else {
      lines.push(`       Import from '${displayTarget}/src/index.js'.`)
    }
    lines.push('')
    lines.push(`       See ${displayTarget}/README.md for configuration and usage.`)
    lines.push('')
  } else {
    lines.push(`  ${step}. Start the provider:`)
    lines.push('')
    lines.push(`       cd ${displayTarget} && ${runScriptCommand(packageManager, 'dev')}`)
    lines.push('')
  }

  return `${lines.join('\n')}\n`
}
