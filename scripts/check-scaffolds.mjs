import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readProviderManifestVersion } from './lib/packages.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const cliBin = join(repoRoot, 'apps', 'cli', 'dist', 'index.js')
const expectedBuildScript =
  "node -e \"require('node:fs').rmSync('dist', { recursive: true, force: true })\" && tsc"

const cases = [
  {
    capability: 'email',
    provider: 'resend',
    readmeHeading: '# Resend Provider',
    compose: false,
    server: true,
  },
  {
    capability: 'email',
    provider: 'smtp',
    readmeHeading: '# SMTP Provider',
    compose: true,
    server: true,
  },
  {
    capability: 'storage',
    provider: 's3',
    readmeHeading: '# S3 Provider',
    compose: false,
    server: false,
  },
]

async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 300_000,
    ...options,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(
      `\`${command} ${args.join(' ')}\` failed with exit code ${result.status}\n` +
        `stdout:\n${result.stdout ?? ''}\nstderr:\n${result.stderr ?? ''}`,
    )
  }
  return result
}

async function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('could not determine a free port'))
        return
      }
      const { port } = address
      server.close(() => resolvePort(port))
    })
  })
}

async function checkServerStart(targetDir) {
  const port = await getFreePort()
  const child = spawn(process.execPath, ['--env-file=.env', 'dist/main.js'], {
    cwd: targetDir,
    env: { ...process.env, PORT: String(port) },
    stdio: 'pipe',
  })

  let output = ''
  child.stdout.on('data', (data) => {
    output += data.toString()
  })
  child.stderr.on('data', (data) => {
    output += data.toString()
  })

  let exited = false
  let exitCode = null
  const exitPromise = new Promise((resolveExit) => {
    child.once('exit', (code) => {
      exited = true
      exitCode = code
      resolveExit()
    })
  })

  try {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      if (exited) {
        throw new Error(`server exited early with code ${exitCode}\n${output}`)
      }
      try {
        const response = await fetch(`http://127.0.0.1:${port}/health`)
        if (response.ok) {
          const body = await response.json()
          assert.deepEqual(body, { ok: true })
          return
        }
      } catch {
        // Server not ready yet.
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 100))
    }
    throw new Error(`server did not become healthy on port ${port}\n${output}`)
  } finally {
    if (!exited) {
      child.kill('SIGTERM')
      await Promise.race([exitPromise, new Promise((resolveWait) => setTimeout(resolveWait, 2000))])
      if (!exited) child.kill('SIGKILL')
    }
  }
}

async function checkGeneratedProvider(testCase, projectDir) {
  const { capability, provider, readmeHeading, compose, server } = testCase
  const targetDir = join(projectDir, 'backend', capability)

  await stat(targetDir)

  const manifestPath = join(
    repoRoot,
    'registry',
    capability,
    'providers',
    provider,
    'provider.yaml',
  )
  const expectedVersion = readProviderManifestVersion(await readFile(manifestPath, 'utf8'))

  const pkg = JSON.parse(await readFile(join(targetDir, 'package.json'), 'utf8'))
  assert.equal(pkg.name, `plughub-backend-${capability}-${provider}`)
  assert.equal(pkg.version, expectedVersion)
  assert.equal(pkg.private, true)
  assert.equal(pkg.publishConfig, undefined)
  assert.equal(pkg.files, undefined)
  assert.equal(pkg.scripts.build, expectedBuildScript)
  assert.equal(pkg.scripts.typecheck, 'tsc --noEmit')
  assert.equal(pkg.scripts.test, 'vitest run')
  if (server) {
    assert.equal(typeof pkg.scripts.dev, 'string')
    assert.equal(typeof pkg.scripts.start, 'string')
  } else {
    assert.equal(pkg.scripts.dev, undefined)
    assert.equal(pkg.scripts.start, undefined)
  }

  const backkitJson = JSON.parse(await readFile(join(targetDir, 'backkit.json'), 'utf8'))
  assert.equal(backkitJson.providerVersion, expectedVersion)

  const tsconfig = JSON.parse(await readFile(join(targetDir, 'tsconfig.json'), 'utf8'))
  assert.equal(tsconfig.extends, undefined)

  const readme = await readFile(join(targetDir, 'README.md'), 'utf8')
  assert.ok(readme.startsWith(readmeHeading), `unexpected README heading for ${provider}`)
  assert.equal(await exists(join(targetDir, 'docker-compose.yml')), compose)
  assert.equal(await exists(join(targetDir, '.env.example')), true)
  assert.equal(await exists(join(targetDir, '.env')), true)
  assert.equal(await exists(join(targetDir, 'tests', 'smoke.test.ts')), true)

  run('pnpm', ['install', '--reporter=append-only'], { cwd: targetDir })
  run('pnpm', ['run', 'build'], { cwd: targetDir })
  run('pnpm', ['run', 'typecheck'], { cwd: targetDir })
  run('pnpm', ['run', 'test'], { cwd: targetDir })

  if (server) {
    await stat(join(targetDir, 'dist', 'main.js'))
    await checkServerStart(targetDir)
  }
}

async function main() {
  if (!(await exists(cliBin))) {
    throw new Error(`CLI is not built at ${cliBin}. Run the workspace build first.`)
  }

  const workspace = await mkdtemp(join(tmpdir(), 'plughub-scaffolds-'))
  try {
    for (const testCase of cases) {
      const { capability, provider, server } = testCase
      const projectDir = join(workspace, `${capability}-${provider}`)
      await mkdir(projectDir, { recursive: true })

      const env = { ...process.env }
      delete env.BACKKIT_REGISTRY

      const result = run(
        process.execPath,
        [cliBin, 'add', capability, '--provider', provider, '--no-install'],
        { cwd: projectDir, env },
      )

      assert.match(
        result.stdout,
        new RegExp(`Added ${capability} \\(${provider}\\) to \\./backend/${capability}`),
      )
      if (server) {
        assert.match(result.stdout, /Start the provider/)
        assert.match(result.stdout, /dev/)
        assert.doesNotMatch(result.stdout, /docker compose up/)
      } else {
        assert.doesNotMatch(result.stdout, /Start the provider/)
        assert.doesNotMatch(result.stdout, /\bp?npm (?:run )?dev\b/)
        assert.match(result.stdout, /src\/index\.js/)
        assert.match(result.stdout, /README\.md/)
      }

      await checkGeneratedProvider(testCase, projectDir)
      console.log(
        `✓ scaffold ${capability} (${provider}) builds, typechecks, tests${server ? ', and starts' : ''}`,
      )
    }
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
