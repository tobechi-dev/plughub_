import { join, resolve } from 'node:path'
import { confirm, isCancel } from '@clack/prompts'
import type { ProviderManifest } from '@plughub_/core'
import type { Command } from 'commander'
import type { EmailScaffoldMode } from '../lib/emailIntegration.js'
import { CliError } from '../lib/errors.js'
import { formatSetupGuidance } from '../lib/guidance.js'
import { installDependencies } from '../lib/install.js'
import { updateProjectMetadata, validateProjectMetadata } from '../lib/metadata.js'
import { detectPackageManager, type PackageManager } from '../lib/pm.js'
import { type CapabilitySummary, findRegistryRoot, loadCapabilities } from '../lib/registry.js'
import {
  resolveScaffoldDependencies,
  rollbackScaffold,
  ScaffoldError,
  type ScaffoldResult,
  scaffoldProvider,
} from '../lib/scaffold.js'
import { isInteractiveTerminal } from '../lib/terminal.js'

interface AddOptions {
  provider?: string
  force?: boolean
  http?: boolean
  json?: boolean
  install?: boolean // Commander maps --no-install to this being false
}

export function registerAddCommand(program: Command): void {
  program
    .command('add <capability>')
    .description('Add a capability to the current project')
    .option('--provider <id>', 'Provider to use when multiple are available')
    .option(
      '--force',
      'Back up and regenerate an existing target directory (preserves user files in the backup)',
    )
    .option(
      '--http',
      'Email only: opt into an app-owned HTTP bootstrap with loopback-first defaults and warnings',
    )
    .option('--no-install', 'Skip installing dependencies automatically')
    .option('--json', 'Output as JSON')
    .action(async (capabilityId: string, options: AddOptions) => {
      await runAdd(capabilityId, options)
    })
}

async function runAdd(capabilityId: string, options: AddOptions): Promise<void> {
  const registryRoot = await findRegistryRoot()
  if (!registryRoot) {
    throw new CliError('REGISTRY_NOT_FOUND', 'could not find a registry.', {
      hint: 'run from inside the Plughub repo, or set BACKKIT_REGISTRY.',
    })
  }

  const capabilities = await loadCapabilities(registryRoot, options.json ? { warn: () => {} } : {})
  const capability = capabilities.find((c) => c.manifest.id === capabilityId)
  if (!capability) {
    const available = capabilities.map((c) => c.manifest.id)
    throw new CliError('UNKNOWN_CAPABILITY', `unknown capability "${capabilityId}".`, {
      hint: `available: ${available.join(', ') || '(none)'}`,
      details: { available },
    })
  }

  const provider = pickProvider(capability, options.provider)
  const mode: EmailScaffoldMode = options.http === true ? 'http' : 'in-process'
  if (options.http && capability.manifest.id !== 'email') {
    throw new CliError(
      'INVALID_ARGUMENT',
      '`--http` is only supported for the package-based email capability.',
      {
        hint: 'Storage S3 uses its existing legacy source-copy scaffold path without HTTP generation.',
      },
    )
  }

  const targetDir = resolve(process.cwd(), 'backend', capability.manifest.id)
  const providerDir = join(registryRoot, capability.manifest.id, 'providers', provider.id)
  let dependencies: string[]
  try {
    dependencies = await resolveScaffoldDependencies(
      capability.manifest,
      provider,
      mode,
      capability.manifest.id === 'email' ? undefined : providerDir,
    )
  } catch (error) {
    if (error instanceof ScaffoldError) {
      throw new CliError(error.code, error.message)
    }
    throw error
  }
  await validateProjectMetadata(process.cwd())

  let pm: PackageManager | undefined
  let shouldInstall = false

  if (!options.json && options.install !== false && dependencies.length > 0) {
    if (!isInteractiveTerminal()) {
      throw new CliError(
        'NON_INTERACTIVE',
        'cannot prompt to install dependencies in a non-interactive shell.',
        {
          hint: 'Re-run with --no-install to scaffold without installing, or --json for machine-readable output.',
        },
      )
    }

    pm = await detectPackageManager(process.cwd())
    process.stdout.write('\n')

    const answer = await confirm({
      message: `Install required dependencies using ${pm}?`,
      initialValue: true,
    })

    if (isCancel(answer)) {
      process.stderr.write('\nOperation cancelled.\n')
      return
    }

    shouldInstall = answer === true
  }

  let result: ScaffoldResult
  try {
    result = await scaffoldProvider({
      ...(capability.manifest.id === 'email' ? {} : { providerDir }),
      targetDir,
      capability: capability.manifest,
      provider,
      force: options.force,
      mode,
    })
  } catch (error) {
    if (error instanceof ScaffoldError) {
      throw new CliError(error.code, error.message)
    }
    throw error
  }

  let rootUpdated: boolean
  try {
    rootUpdated = await updateProjectMetadata(process.cwd(), capability.manifest.id, provider.id)
  } catch (error) {
    const metadataMessage = error instanceof Error ? error.message : String(error)
    const code = error instanceof CliError ? error.code : 'METADATA_WRITE_FAILED'
    const hint =
      error instanceof CliError && error.hint
        ? error.hint
        : 'Fix the root backkit.json permissions or filesystem and re-run the command.'
    let rollbackNote: string
    try {
      await rollbackScaffold(result)
      rollbackNote = result.backupDir
        ? `Restored the previous target from ${result.backupDir}; the backup remains available.`
        : `Removed the newly generated target at ${result.targetDir}.`
    } catch (rollbackError) {
      const rollbackMessage =
        rollbackError instanceof Error ? rollbackError.message : String(rollbackError)
      rollbackNote = result.backupDir
        ? `Rollback failed (${rollbackMessage}); the backup remains available at ${result.backupDir}.`
        : `Rollback failed (${rollbackMessage}); the generated target may remain at ${result.targetDir}.`
    }
    throw new CliError(
      code,
      `Could not update root backkit.json: ${metadataMessage}. ${rollbackNote}`,
      { hint },
    )
  }
  if (rootUpdated) result.filesCopied.push('backkit.json')

  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    return
  }

  pm = pm ?? (await detectPackageManager(process.cwd()))
  let didInstall = false

  if (shouldInstall) {
    process.stdout.write('\n')
    try {
      await installDependencies(pm, result.targetDir)
      didInstall = true
    } catch (error) {
      process.stderr.write(`\n⚠️ Failed to auto-install dependencies: ${String(error)}\n`)
      process.stderr.write('You can install them manually later.\n')
    }
  }

  process.stdout.write(
    formatSetupGuidance({
      capability,
      provider,
      result,
      didInstall,
      packageManager: pm,
    }),
  )
}

function pickProvider(capability: CapabilitySummary, requestedId?: string): ProviderManifest {
  if (requestedId) {
    const match = capability.providers.find((p) => p.id === requestedId)
    if (!match) {
      const available = capability.providers.map((p) => p.id)
      throw new CliError(
        'UNKNOWN_PROVIDER',
        `unknown provider "${requestedId}" for capability "${capability.manifest.id}".`,
        {
          hint: `available: ${available.join(', ') || '(none)'}`,
          details: { available },
        },
      )
    }
    return match
  }

  const providers = capability.providers
  if (providers.length === 0) {
    throw new CliError(
      'NO_PROVIDERS',
      `capability "${capability.manifest.id}" has no providers yet.`,
    )
  }
  if (providers.length === 1) return providers[0] as ProviderManifest

  const available = providers.map((p) => p.id)
  throw new CliError(
    'MULTIPLE_PROVIDERS',
    `capability "${capability.manifest.id}" has multiple providers.`,
    {
      hint: `specify one with --provider <id>\navailable: ${available.join(', ')}`,
      details: { available },
    },
  )
}
