import { copyFile, readFile, readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { parse } from 'yaml'

const appRoot = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(appRoot, '../..')

type YamlRecord = Record<string, unknown>

/**
 * Exposes the repository's registry manifests to the site at build time.
 *
 * The site never re-types capability or provider data, so the registry page
 * cannot drift from the manifests the CLI ships.
 */
function registryPlugin(): Plugin {
  const virtualId = 'virtual:plughub-registry'
  const resolvedId = `\0${virtualId}`

  return {
    name: 'plughub-registry',
    resolveId(id) {
      return id === virtualId ? resolvedId : null
    },
    async load(id) {
      if (id !== resolvedId) return null

      const registryRoot = join(repoRoot, 'registry')
      const entries = await readdir(registryRoot, { withFileTypes: true })
      const capabilities: Array<{ manifest: YamlRecord; providers: YamlRecord[] }> = []

      for (const entry of entries) {
        if (!entry.isDirectory()) continue

        const capabilityPath = join(registryRoot, entry.name, 'capability.yaml')
        this.addWatchFile(capabilityPath)

        let manifest: YamlRecord
        try {
          manifest = parse(await readFile(capabilityPath, 'utf8')) as YamlRecord
        } catch {
          continue
        }

        const providers: YamlRecord[] = []
        const providersDir = join(registryRoot, entry.name, 'providers')

        try {
          const providerEntries = await readdir(providersDir, { withFileTypes: true })
          for (const providerEntry of providerEntries) {
            if (!providerEntry.isDirectory()) continue
            const providerPath = join(providersDir, providerEntry.name, 'provider.yaml')
            this.addWatchFile(providerPath)
            try {
              const provider = parse(await readFile(providerPath, 'utf8')) as YamlRecord
              const envExamplePath = join(providersDir, providerEntry.name, '.env.example')
              const envExample = await fileExists(envExamplePath)
              if (envExample) this.addWatchFile(envExamplePath)
              providers.push({ ...provider, envExample })
            } catch {
              continue
            }
          }
        } catch {
          // A capability without providers is valid while it is being designed.
        }

        providers.sort((a, b) => String(a.id).localeCompare(String(b.id)))
        capabilities.push({ manifest, providers })
      }

      capabilities.sort((a, b) => String(a.manifest.id).localeCompare(String(b.manifest.id)))

      return `export default ${JSON.stringify({ capabilities })};`
    },
  }
}

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/**
 * Static hosts differ in how they handle SPA deep links. Vercel is configured
 * with filesystem-first routes; Cloudflare Pages serves `404.html` when a path
 * does not exist. Copying the built shell keeps both working.
 */
function spaFallbackPlugin(): Plugin {
  let outDir = ''
  return {
    name: 'plughub-spa-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    async writeBundle() {
      await copyFile(join(outDir, 'index.html'), join(outDir, '404.html'))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), registryPlugin(), spaFallbackPlugin()],
})
