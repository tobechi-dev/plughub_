import { join, resolve } from 'node:path'
import * as p from '@clack/prompts'
import type { ProviderManifest } from '@plughub_/core'
import type { Command } from 'commander'
import { CliError } from '../lib/errors.js'
import { installDependencies } from '../lib/install.js'
import { mergeProjectMetadata, validateProjectMetadata } from '../lib/metadata.js'
import { detectPackageManager } from '../lib/pm.js'
import { findRegistryRoot, loadCapabilities } from '../lib/registry.js'
import { ScaffoldError, scaffoldProvider } from '../lib/scaffold.js'
import { isInteractiveTerminal } from '../lib/terminal.js'

export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('Interactively set up Plughub in your project')
    .action(async () => {
      await runInit()
    })
}

export async function runInit(): Promise<void> {
  if (!isInteractiveTerminal()) {
    throw new CliError('NON_INTERACTIVE', '`backkit init` requires an interactive terminal.', {
      hint: 'Use `backkit add <capability> --provider <id>` for non-interactive setup.',
    })
  }

  const registryRoot = await findRegistryRoot()
  if (!registryRoot) {
    throw new CliError('REGISTRY_NOT_FOUND', 'could not find a registry.', {
      hint: 'run from inside the Plughub repo, or set BACKKIT_REGISTRY.',
    })
  }
  await validateProjectMetadata(process.cwd())

  p.intro("Welcome to Plughub! Let's set up your backend.")

  const capabilities = await loadCapabilities(registryRoot)

  // 1. Ask which capabilities they want
  const selectedCapabilities = await p.multiselect({
    message: 'Which capabilities do you want to add?',
    options: capabilities.map((c) => ({
      value: c.manifest.id,
      label: c.manifest.name,
      hint: c.manifest.description,
    })),
    required: true,
  })

  if (p.isCancel(selectedCapabilities)) {
    p.cancel('Operation cancelled.')
    process.exit(0)
  }

  const installed: Record<string, string> = {}
  const scaffolded: { targetDir: string; dependencies: string[] }[] = []

  // 2. For each capability, ask for the provider
  for (const capId of selectedCapabilities as string[]) {
    const capability = capabilities.find((c) => c.manifest.id === capId)
    if (!capability) continue

    let provider: ProviderManifest

    if (capability.providers.length === 1) {
      provider = capability.providers[0] as ProviderManifest
      p.log.info(`Auto-selecting ${provider.name} for ${capability.manifest.name}.`)
    } else {
      const selectedProviderId = await p.select({
        message: `Select a provider for ${capability.manifest.name}`,
        options: capability.providers.map((pr) => ({
          value: pr.id,
          label: pr.name,
          hint: pr.description,
        })),
      })

      if (p.isCancel(selectedProviderId)) {
        p.cancel('Operation cancelled.')
        process.exit(0)
      }

      const foundProvider = capability.providers.find((pr) => pr.id === selectedProviderId)
      if (!foundProvider) continue
      provider = foundProvider
    }

    const targetDir = resolve(process.cwd(), 'backend', capability.manifest.id)
    const providerDir = join(registryRoot, capability.manifest.id, 'providers', provider.id)
    if (capability.manifest.id === 'email') {
      p.log.info(
        'Generating the default in-process Email service (use `backkit add email --http` to opt into HTTP).',
      )
    }

    // Scaffold it
    try {
      const result = await scaffoldProvider({
        ...(capability.manifest.id === 'email' ? {} : { providerDir }),
        targetDir,
        capability: capability.manifest,
        provider,
        mode: 'in-process',
      })
      scaffolded.push({ targetDir: result.targetDir, dependencies: result.dependencies })
    } catch (error) {
      if (error instanceof ScaffoldError) {
        p.cancel(error.message)
        process.exit(1)
      }
      throw error
    }

    installed[capability.manifest.id] = provider.id
  }

  // 3. Merge into root backkit.json to track what was installed
  await mergeProjectMetadata(process.cwd(), installed, { create: true })

  // 4. Ask to install dependencies
  const targetsWithDeps = scaffolded.filter((s) => s.dependencies.length > 0)
  if (targetsWithDeps.length > 0) {
    const pm = await detectPackageManager(process.cwd())

    const shouldInstall = await p.confirm({
      message: `Install required dependencies using ${pm}?`,
      initialValue: true,
    })

    if (p.isCancel(shouldInstall)) {
      p.cancel('Operation cancelled.')
      process.exit(0)
    }

    if (shouldInstall) {
      let installFailed = false
      for (const target of targetsWithDeps) {
        p.log.step(`Installing dependencies in ${target.targetDir}...`)
        try {
          await installDependencies(pm, target.targetDir)
        } catch (error) {
          p.log.error(`Failed to install dependencies: ${String(error)}`)
          installFailed = true
        }
      }
      if (installFailed) {
        p.outro('Backend scaffolded, but some dependencies failed to install.')
        return
      }
    } else {
      p.log.info(
        `Skipped installation. Run \`cd backend/<capability> && ${pm} install\` in each generated directory.`,
      )
    }
  }

  p.outro('Success! Your backend is ready. Check ./backend/ for your new services.')
}
