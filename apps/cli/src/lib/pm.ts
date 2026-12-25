import { stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun'

export async function detectPackageManager(dir: string): Promise<PackageManager> {
  const checks: { pm: PackageManager; file: string }[] = [
    { pm: 'pnpm', file: 'pnpm-lock.yaml' },
    { pm: 'yarn', file: 'yarn.lock' },
    { pm: 'bun', file: 'bun.lockb' },
    { pm: 'bun', file: 'bun.lock' },
    { pm: 'npm', file: 'package-lock.json' },
  ]

  let current = resolve(dir)
  while (true) {
    for (const check of checks) {
      try {
        await stat(join(current, check.file))
        return check.pm
      } catch {
        // Continue searching this directory and then walk up.
      }
    }

    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }

  return 'npm' // Fallback
}

export function runScriptCommand(pm: PackageManager, script: string): string {
  switch (pm) {
    case 'npm':
      return `npm run ${script}`
    case 'bun':
      return `bun run ${script}`
    case 'yarn':
      return `yarn ${script}`
    default:
      return `pnpm ${script}`
  }
}
