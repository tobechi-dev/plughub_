import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const sharedDir = join(repoRoot, 'registry', 'email', 'shared')
const providers = ['resend', 'smtp'].map((provider) =>
  join(repoRoot, 'registry', 'email', 'providers', provider),
)
const groups = [
  {
    sourceDir: sharedDir,
    targetDir: 'src',
    files: [
      'adapter.ts',
      'config-utils.ts',
      'errors.ts',
      'reliability.ts',
      'schemas.ts',
      'server.ts',
      'store.ts',
      'transport.ts',
    ],
  },
  {
    sourceDir: join(sharedDir, 'tests'),
    targetDir: 'tests',
    files: [
      'contract.test.ts',
      'reliability.test.ts',
      'store.test.ts',
      'helpers/fake-transport.ts',
    ],
  },
]

const checkOnly = process.argv.includes('--check')
let drifted = false

for (const group of groups) {
  for (const file of group.files) {
    const sourcePath = join(group.sourceDir, file)
    if (!existsSync(sourcePath)) {
      console.error(`Missing shared email runtime file: ${sourcePath}`)
      process.exit(1)
    }
    const sourceContent = readFileSync(sourcePath, 'utf8')
    for (const providerDir of providers) {
      const targetPath = join(providerDir, group.targetDir, file)
      const targetContent = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null
      if (targetContent !== sourceContent) {
        drifted = true
        if (checkOnly) {
          console.error(`Out of sync: ${targetPath}`)
        } else {
          copyFileSync(sourcePath, targetPath)
          console.log(`Synced ${targetPath}`)
        }
      }
    }
  }
}

if (checkOnly && drifted) {
  console.error('Shared email runtime is out of sync. Run `node scripts/sync-email-runtime.mjs`.')
  process.exit(1)
}
if (checkOnly) {
  console.log('Shared email runtime is in sync.')
}
