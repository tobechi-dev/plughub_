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

  if (result.backupDir) {
    const relativeBackup = relative(cwd, result.backupDir).replaceAll('\\', '/')
    lines.push(
      `  Previous target backed up to ${relativeBackup.startsWith('.') ? relativeBackup : `./${relativeBackup}`}`,
    )
    lines.push('')
  }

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

  if (capability.manifest.id === 'email' && result.mode === 'http') {
    lines.push(`  ${step}. Start the generated HTTP server (explicit --http opt-in):`)
    lines.push('')
    lines.push(`       cd ${displayTarget} && ${runScriptCommand(packageManager, 'dev')}`)
    lines.push('')
    lines.push('     Defaults to loopback http://127.0.0.1:8787 (HOST/PORT overridable).')
    lines.push('')
    lines.push('     ⚠️  Not production-hardened. No authentication, authorization, sender/tenant')
    lines.push('     policy, rate limiting, or TLS. Do not expose publicly without separate')
    lines.push('     application or reverse-proxy controls; non-loopback HOST values warn.')
    lines.push('     Baseline guardrails: 1 MiB body cap (413), 30s timeout (504), 10 concurrent')
    lines.push('     requests (503), 10s graceful shutdown. SEC-02 remains open.')
    lines.push('')
    lines.push(`       See ${displayTarget}/README.md for configuration, warnings, and limits.`)
    lines.push('')
    step++
  } else if (capability.manifest.id === 'email') {
    lines.push(`  ${step}. Use the in-process ${capability.manifest.id} service in your app:`)
    lines.push('')
    lines.push(`       import { createEmailServiceFromEnv } from '${displayTarget}/src/email.js'`)
    lines.push('       const email = createEmailServiceFromEnv()')
    lines.push('')
    lines.push(
      '     Default mode is in-process: no HTTP server, Hono dependencies, or start script.',
    )
    lines.push(`     Use --http explicitly if you want an app-owned HTTP bootstrap.`)
    lines.push('')
    lines.push(`       See ${displayTarget}/README.md for configuration and usage.`)
    lines.push('')
    step++
  } else if (provider.deploy?.type === 'none') {
    lines.push(`  ${step}. Use the ${capability.manifest.id} service in your app:`)
    lines.push('')
    if (capability.manifest.id === 'storage') {
      lines.push(
        `       import { createStorageService, loadConfig } from '${displayTarget}/src/index.js'`,
      )
      lines.push('       const storage = createStorageService(loadConfig())')
      lines.push('')
      lines.push(
        '     This is the existing legacy source-copy scaffold path; a future package migration is separate.',
      )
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
