import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const cliRoot = join(repoRoot, 'apps', 'cli')
const cliBin = join(cliRoot, 'dist', 'index.js')
const cliPackage = JSON.parse(readFileSync(join(cliRoot, 'package.json'), 'utf8'))
const workspace = mkdtempSync(join(tmpdir(), 'plughub-scaffolds-'))

const tarballs = {}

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

function runExpectFailure(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 300_000,
    ...options,
  })
  if (result.error) throw result.error
  if (result.status === 0) {
    throw new Error(
      `Expected \`${command} ${args.join(' ')}\` to fail, but it succeeded.\nstdout:\n${result.stdout ?? ''}`,
    )
  }
  return result
}

function cliEnv(overrides = {}) {
  const env = { ...process.env, NO_COLOR: '1', ...overrides }
  if (overrides.BACKKIT_REGISTRY === undefined) delete env.BACKKIT_REGISTRY
  return env
}

function runCli(args, options = {}) {
  return run(process.execPath, [cliBin, ...args], {
    cwd: options.cwd ?? workspace,
    env: cliEnv(options.env),
  })
}

function runCliExpectFailure(args, options = {}) {
  return runExpectFailure(process.execPath, [cliBin, ...args], {
    cwd: options.cwd ?? workspace,
    env: cliEnv(options.env),
  })
}

function packPackage(relativeDir, packageName) {
  const destination = join(workspace, 'tarballs')
  mkdirSync(destination, { recursive: true })
  const before = new Set(readdirSync(destination))
  const cwd = join(repoRoot, relativeDir)
  // Build through the package's clean build script, then pack with pnpm (which
  // rewrites workspace: ranges) without lifecycle scripts to keep fixture
  // setup deterministic on constrained CI runtimes.
  run('npm', ['run', 'build'], { cwd })
  run('pnpm', ['pack', '--pack-destination', destination], {
    cwd,
    env: {
      ...process.env,
      CI: '1',
      NO_UPDATE_NOTIFIER: '1',
      npm_config_manage_package_manager_versions: 'false',
      npm_config_ignore_scripts: 'true',
      npm_config_update_notifier: 'false',
    },
  })
  const created = readdirSync(destination).filter(
    (name) => name.endsWith('.tgz') && !before.has(name),
  )
  assert.equal(created.length, 1, `expected one tarball for ${packageName}`)
  const tarball = join(destination, created[0])
  tarballs[packageName] = tarball
  return tarball
}

function fileOverride(packageName) {
  const tarball = tarballs[packageName]
  assert.ok(tarball, `missing tarball for ${packageName}`)
  return `file:${tarball.split(sep).join('/')}`
}

function installFixture(targetDir, overrideNames) {
  const packagePath = join(targetDir, 'package.json')
  const pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
  assert.equal(pkg.pnpm, undefined, 'generated package.json must not contain fixture overrides')
  if (overrideNames.length > 0) {
    const overrides = {}
    for (const name of overrideNames) overrides[name] = fileOverride(name)
    // Local tarball overrides are fixture-only install plumbing. The generated
    // dependencies keep their production ranges untouched.
    pkg.pnpm = { overrides }
    writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`)
  }
  run('pnpm', ['install', '--ignore-scripts', '--reporter=append-only'], { cwd: targetDir })
  return pkg
}

function assertInstalled(targetDir, names) {
  const manifest = JSON.parse(readFileSync(join(targetDir, 'package.json'), 'utf8'))
  for (const name of names) {
    const direct = join(targetDir, 'node_modules', ...name.split('/'), 'package.json')
    if (existsSync(direct)) {
      assert.equal(JSON.parse(readFileSync(direct, 'utf8')).name, name)
      continue
    }
    // pnpm's isolated layout keeps transitive dependencies nested beside the
    // package that declares them. Resolve through each direct dependency and
    // locate the package.json of the resolved entry point.
    let resolved
    for (const dep of Object.keys(manifest.dependencies ?? {})) {
      const depDir = join(targetDir, 'node_modules', ...dep.split('/'))
      if (!existsSync(depDir)) continue
      const require = createRequire(join(realpathSync(depDir), 'package.json'))
      try {
        resolved = require.resolve(name)
        break
      } catch {
        // Try the next direct dependency.
      }
    }
    assert.ok(resolved, `${name} must be installed in ${targetDir}`)
    let dir = dirname(resolved)
    let installedName
    while (dir !== dirname(dir)) {
      const candidate = join(dir, 'package.json')
      if (existsSync(candidate)) {
        const parsed = JSON.parse(readFileSync(candidate, 'utf8'))
        if (typeof parsed.name === 'string') {
          installedName = parsed.name
          break
        }
      }
      dir = dirname(dir)
    }
    assert.equal(installedName, name)
  }
}

function assertAbsent(targetDir, names) {
  for (const name of names) {
    assert.equal(
      existsSync(join(targetDir, 'node_modules', ...name.split('/'))),
      false,
      `${name} must not be installed in ${targetDir}`,
    )
  }
}

function runFixtureScript(targetDir, args) {
  return run('pnpm', args, { cwd: targetDir })
}

function listFiles(dir, prefix = '') {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue
      files.push(...listFiles(fullPath, relativePath))
    } else if (entry.isFile()) {
      files.push(relativePath)
    }
  }
  return files.sort()
}

function assertNoCopiedRuntime(targetDir, mode) {
  const expectedFiles = [
    '.env',
    '.env.example',
    'README.md',
    'backkit.json',
    'package.json',
    'src/email.ts',
    'tests/smoke.test.ts',
    'tsconfig.json',
    ...(mode === 'http' ? ['src/app.ts', 'src/main.ts'] : []),
  ].sort()
  const files = listFiles(targetDir)
  assert.deepEqual(
    files,
    expectedFiles,
    `generated ${mode} Email scaffold has unexpected file set: ${files.join(', ')}`,
  )

  for (const forbiddenName of [
    'adapter.ts',
    'config-utils.ts',
    'errors.ts',
    'http-retry.ts',
    'index.ts',
    'lib.ts',
    'nodemailer.ts',
    'reliability.ts',
    'resend.ts',
    'schemas.ts',
    'server.ts',
    'store.ts',
    'transport.ts',
  ]) {
    assert.equal(
      files.some((file) => basename(file) === forbiddenName),
      false,
      `generated scaffold must not contain copied runtime file ${forbiddenName}`,
    )
  }
  for (const file of files) {
    assert.equal(file.includes('/transports/'), false, `unexpected transports path ${file}`)
    assert.equal(file.includes('/shared/'), false, `unexpected shared runtime path ${file}`)
    if (file.startsWith('src/') && file.endsWith('.ts')) {
      const source = readFileSync(join(targetDir, file), 'utf8')
      for (const forbiddenSymbol of [
        'class EmailError',
        'function createEmailServiceFromTransport',
        'function createAdapter',
        'function createInMemoryEmailStore',
        'function createRequestSignal',
        'function runWithRetries',
        'const DEFAULT_STORE_MAX_ENTRIES',
        'function computeRetryDelay',
        'api.resend.com',
      ]) {
        assert.equal(
          source.includes(forbiddenSymbol),
          false,
          `generated ${file} contains copied runtime symbol: ${forbiddenSymbol}`,
        )
      }
      assert.equal(
        source.includes('createServer('),
        false,
        `generated ${file} must not expose createServer`,
      )
    }
  }

  const emailSource = readFileSync(join(targetDir, 'src', 'email.ts'), 'utf8')
  if (mode === 'in-process') {
    assert.equal(emailSource.includes('@hono/node-server'), false)
    assert.equal(emailSource.includes('hono'), false)
    assert.equal(emailSource.includes('@plughub_/email-hono'), false)
  } else {
    const appSource = readFileSync(join(targetDir, 'src', 'app.ts'), 'utf8')
    const mainSource = readFileSync(join(targetDir, 'src', 'main.ts'), 'utf8')
    assert.match(appSource, /from '@plughub_\/email-hono'/)
    assert.match(appSource, /from '@plughub_\/email'/)
    assert.match(appSource, /readBoundedBody/)
    assert.match(appSource, /inFlight/)
    assert.match(appSource, /413/)
    assert.match(appSource, /503/)
    assert.match(appSource, /504/)
    assert.match(mainSource, /from '@hono\/node-server'/)
    assert.match(mainSource, /127\.0\.0\.1/)
    assert.equal(mainSource.includes("'0.0.0.0'"), false)
    assert.match(mainSource, /SIGINT/)
    assert.match(mainSource, /SIGTERM/)
    assert.match(mainSource, /SEC-02/)
  }
}

function assertMode(mode) {
  assert.equal(mode, 0o600, `expected mode 0600, got ${mode.toString(8)}`)
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function registryManifest(capability, provider) {
  const capabilityManifest = parseYaml(
    readFileSync(join(repoRoot, 'registry', capability, 'capability.yaml'), 'utf8'),
  )
  const providerManifest = parseYaml(
    readFileSync(
      join(repoRoot, 'registry', capability, 'providers', provider, 'provider.yaml'),
      'utf8',
    ),
  )
  return { capabilityManifest, providerManifest }
}

function expectedInProcessDependencies(capability, provider) {
  const { capabilityManifest, providerManifest } = registryManifest(capability, provider)
  return {
    canonical: capabilityManifest.packages.canonical,
    provider: providerManifest.packages.provider,
    canonicalRange: capabilityManifest.packages.canonical.range,
    providerRange: providerManifest.packages.provider.range,
    capabilityManifest,
    providerManifest,
  }
}

function expectedHttpDependencies(capability, provider) {
  const metadata = expectedInProcessDependencies(capability, provider)
  const integration = metadata.capabilityManifest.packages.integrations.find(
    (entry) => entry.id === 'hono',
  )
  assert.ok(integration, 'Email capability metadata must declare the hono integration')
  return { ...metadata, integration }
}

function testCliBundleExclusions() {
  const bundleRoot = join(cliRoot, 'dist', 'registry')
  assert.equal(existsSync(join(bundleRoot, 'email', 'capability.yaml')), true)
  assert.equal(existsSync(join(bundleRoot, 'email', 'providers', 'resend', 'provider.yaml')), true)
  assert.equal(existsSync(join(bundleRoot, 'email', 'providers', 'smtp', 'provider.yaml')), true)
  assert.equal(existsSync(join(bundleRoot, 'email', 'shared')), false)
  assert.equal(existsSync(join(bundleRoot, 'email', 'providers', 'resend', 'src')), false)
  assert.equal(existsSync(join(bundleRoot, 'email', 'providers', 'smtp', 'src')), false)
  assert.equal(
    existsSync(join(bundleRoot, 'storage', 'providers', 's3', 'src', 'index.ts')),
    true,
    'Storage S3 source-copy provider must remain bundled',
  )
}

function testInProcessResend() {
  const projectDir = join(workspace, 'inprocess-resend')
  mkdirSync(projectDir, { recursive: true })
  const targetDir = join(projectDir, 'backend', 'email')
  const expected = expectedInProcessDependencies('email', 'resend')

  const result = JSON.parse(
    runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'], {
      cwd: projectDir,
    }).stdout,
  )
  assert.equal(result.targetDir, targetDir)
  assert.equal(result.mode, 'in-process')
  assert.equal(result.backupDir, undefined)
  assert.deepEqual(result.packages, {
    canonical: expected.canonical,
    provider: expected.provider,
    hostDependencies: [],
  })
  assert.deepEqual(result.dependencies, [
    `@plughub_/email@${expected.canonicalRange}`,
    `@plughub_/provider-email-resend@${expected.providerRange}`,
  ])
  assert.ok(result.filesCopied.includes('backend/email/src/email.ts'))
  assert.ok(result.filesCopied.includes('backend/email/.env'))
  assert.equal(
    result.filesCopied.some((file) => file.includes('src/index.ts')),
    false,
  )
  assert.equal(
    result.filesCopied.some((file) => file.includes('src/main.ts')),
    false,
  )
  assert.equal(
    result.filesCopied.some((file) => file.includes('transports')),
    false,
  )
  assert.equal(existsSync(join(targetDir, 'node_modules')), false)

  assertNoCopiedRuntime(targetDir, 'in-process')
  const pkg = readJson(join(targetDir, 'package.json'))
  assert.equal(pkg.name, 'plughub-backend-email-resend')
  assert.equal(pkg.version, '0.0.0')
  assert.equal(pkg.private, true)
  assert.equal(pkg.prepack, undefined)
  assert.equal(pkg.files, undefined)
  assert.deepEqual(pkg.dependencies, {
    '@plughub_/email': expected.canonicalRange,
    '@plughub_/provider-email-resend': expected.providerRange,
  })
  assert.equal(pkg.dependencies['@plughub_/email-hono'], undefined)
  assert.equal(pkg.dependencies.hono, undefined)
  assert.equal(pkg.dependencies['@hono/node-server'], undefined)
  assert.deepEqual(pkg.scripts, {
    build: 'tsc',
    typecheck: 'tsc --noEmit',
    test: 'vitest run',
  })
  assert.equal(pkg.devDependencies.tsx, undefined)

  const env = readFileSync(join(targetDir, '.env'), 'utf8')
  assert.match(env, /^RESEND_API_KEY=replace-me$/m)
  assert.doesNotMatch(env, /^HOST=/m)
  assert.doesNotMatch(env, /^PORT=/m)
  assertMode(statSync(join(targetDir, '.env')).mode & 0o777)
  assert.equal(readFileSync(join(targetDir, '.env.example'), 'utf8'), env)

  const readme = readFileSync(join(targetDir, 'README.md'), 'utf8')
  assert.match(readme, /in-process/i)
  assert.match(readme, /does not include an HTTP server/i)
  assert.match(readme, /no copied capability runtime source/i)
  assert.match(readme, /createEmailServiceFromEnv/)
  assert.doesNotMatch(readme, /createServer\(/)
  assert.doesNotMatch(readme, /production-hardened/i)

  const meta = readJson(join(targetDir, 'backkit.json'))
  assert.equal(meta.generator, 'backkit')
  assert.equal(meta.generatorVersion, cliPackage.version)
  assert.equal(meta.capability, 'email')
  assert.equal(meta.capabilityVersion, expected.capabilityManifest.version)
  assert.equal(meta.provider, 'resend')
  assert.equal(meta.providerVersion, expected.providerManifest.version)
  assert.equal(meta.mode, 'in-process')
  assert.deepEqual(meta.packages, {
    canonical: expected.canonical,
    provider: expected.provider,
    integration: null,
    hostDependencies: [],
  })
  assert.deepEqual(meta.dependencies, {
    '@plughub_/email': expected.canonicalRange,
    '@plughub_/provider-email-resend': expected.providerRange,
  })
  assert.deepEqual(meta.generatedFiles, [
    '.env',
    '.env.example',
    'README.md',
    'backkit.json',
    'package.json',
    'src/email.ts',
    'tests/smoke.test.ts',
    'tsconfig.json',
  ])
  assert.equal(Number.isNaN(Date.parse(meta.installedAt)), false)

  // N6 negative: injecting a copied runtime file must fail the boundary assertion.
  const injectedDir = join(workspace, 'injected-copied-runtime')
  mkdirSync(join(injectedDir, 'src'), { recursive: true })
  for (const file of [
    '.env',
    '.env.example',
    'README.md',
    'backkit.json',
    'package.json',
    'src/email.ts',
    'tests/smoke.test.ts',
    'tsconfig.json',
  ]) {
    mkdirSync(dirname(join(injectedDir, file)), { recursive: true })
    writeFileSync(join(injectedDir, file), file === 'src/email.ts' ? 'export {}\n' : '')
  }
  writeFileSync(join(injectedDir, 'src', 'store.ts'), 'export class EmailStore {}\n')
  assert.throws(
    () => assertNoCopiedRuntime(injectedDir, 'in-process'),
    /unexpected file set|must not contain copied runtime file/,
  )
  rmSync(join(injectedDir, 'src', 'store.ts'))
  writeFileSync(join(injectedDir, 'src', 'email.ts'), 'class EmailError extends Error {}\n')
  assert.throws(() => assertNoCopiedRuntime(injectedDir, 'in-process'), /copied runtime symbol/)
  rmSync(injectedDir, { recursive: true, force: true })

  installFixture(targetDir, ['@plughub_/email', '@plughub_/provider-email-resend'])
  assertInstalled(targetDir, ['@plughub_/email', '@plughub_/provider-email-resend', 'zod'])
  assertAbsent(targetDir, [
    '@plughub_/email-hono',
    '@plughub_/provider-email-smtp',
    'hono',
    '@hono/node-server',
    'nodemailer',
  ])
  runFixtureScript(targetDir, ['run', 'build'])
  runFixtureScript(targetDir, ['run', 'typecheck'])
  runFixtureScript(targetDir, ['test'])

  const smoke = run(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import assert from 'node:assert/strict'
import { createEmailServiceFromEnv } from './dist/email.js'
const service = createEmailServiceFromEnv({ RESEND_API_KEY: 're_placeholder' })
assert.equal(typeof service.sendEmail, 'function')
assert.equal(typeof service.getEmailStatus, 'function')
console.log('generated in-process import ok')`,
    ],
    { cwd: targetDir },
  )
  assert.match(smoke.stdout, /generated in-process import ok/)
  console.log(
    '✓ Email in-process default scaffold: package glue builds, typechecks, tests, no runtime copies',
  )
  return { projectDir, targetDir }
}

async function testHttpSmtp() {
  const projectDir = join(workspace, 'http-smtp')
  mkdirSync(projectDir, { recursive: true })
  const targetDir = join(projectDir, 'backend', 'email')
  const expected = expectedHttpDependencies('email', 'smtp')
  const hostDeps = Object.fromEntries(
    expected.integration.hostDependencies.map((dependency) => [dependency.name, dependency.range]),
  )

  const result = runCli(['add', 'email', '--provider', 'smtp', '--http', '--no-install'], {
    cwd: projectDir,
  })
  assert.match(result.stdout, /Added email \(smtp\) to \.\/backend\/email/)
  assert.match(result.stdout, /Start the generated HTTP server \(explicit --http opt-in\)/)
  assert.match(result.stdout, /http:\/\/127\.0\.0\.1:8787/)
  assert.match(result.stdout, /npm run dev/)
  assert.match(result.stdout, /Not production-hardened/)
  assert.match(result.stdout, /No authentication/)
  assert.match(result.stdout, /rate limiting/)
  assert.match(result.stdout, /TLS/)
  assert.match(result.stdout, /SEC-02 remains open/)
  assert.doesNotMatch(result.stdout, /Start the provider/)

  assertNoCopiedRuntime(targetDir, 'http')
  const pkg = readJson(join(targetDir, 'package.json'))
  assert.equal(pkg.name, 'plughub-backend-email-smtp')
  assert.equal(pkg.version, '0.0.0')
  assert.equal(pkg.private, true)
  assert.equal(pkg.prepack, undefined)
  assert.deepEqual(pkg.dependencies, {
    '@plughub_/email': expected.canonicalRange,
    '@plughub_/provider-email-smtp': expected.providerRange,
    '@plughub_/email-hono': expected.integration.package.range,
    ...hostDeps,
  })
  assert.equal(pkg.scripts.build, 'tsc')
  assert.equal(pkg.scripts.typecheck, 'tsc --noEmit')
  assert.equal(pkg.scripts.test, 'vitest run')
  assert.equal(pkg.scripts.dev, 'tsx watch --env-file=.env src/main.ts')
  assert.equal(pkg.scripts.start, 'node --env-file=.env dist/main.js')
  assert.ok(pkg.devDependencies.tsx)

  const env = readFileSync(join(targetDir, '.env'), 'utf8')
  assertMode(statSync(join(targetDir, '.env')).mode & 0o777)
  assert.match(env, /^SMTP_HOST=replace-me$/m)
  assert.match(env, /^HOST=127\.0\.0\.1$/m)
  assert.match(env, /^PORT=8787$/m)
  assert.match(env, /^MAX_BODY_BYTES=1048576$/m)
  assert.match(env, /^REQUEST_TIMEOUT_MS=30000$/m)
  assert.match(env, /^MAX_CONCURRENT_REQUESTS=10$/m)
  assert.match(env, /^SHUTDOWN_TIMEOUT_MS=10000$/m)
  assert.match(env, /SEC-02/)
  assert.equal(readFileSync(join(targetDir, '.env.example'), 'utf8'), env)

  const readme = readFileSync(join(targetDir, 'README.md'), 'utf8')
  for (const pattern of [
    /no authentication/i,
    /no authorization/i,
    /no rate limiting/i,
    /no TLS/i,
    /SEC-02 remains open/i,
    /127\.0\.0\.1/,
    /1048576/,
    /413/,
    /30000/,
    /504/,
    /MAX_CONCURRENT_REQUESTS/,
    /503/,
    /SHUTDOWN_TIMEOUT_MS/,
    /explicit `--http` opt-in/i,
  ]) {
    assert.match(readme, pattern)
  }

  const meta = readJson(join(targetDir, 'backkit.json'))
  assert.equal(meta.generatorVersion, cliPackage.version)
  assert.equal(meta.capabilityVersion, expected.capabilityManifest.version)
  assert.equal(meta.providerVersion, expected.providerManifest.version)
  assert.equal(meta.mode, 'http')
  assert.deepEqual(meta.packages, {
    canonical: expected.canonical,
    provider: expected.provider,
    integration: expected.integration.package,
    hostDependencies: expected.integration.hostDependencies,
  })
  assert.deepEqual(meta.dependencies, {
    '@plughub_/email': expected.canonicalRange,
    '@plughub_/provider-email-smtp': expected.providerRange,
    '@plughub_/email-hono': expected.integration.package.range,
    ...hostDeps,
  })
  assert.ok(meta.generatedFiles.includes('src/app.ts'))
  assert.ok(meta.generatedFiles.includes('src/main.ts'))

  installFixture(targetDir, [
    '@plughub_/email',
    '@plughub_/email-hono',
    '@plughub_/provider-email-smtp',
  ])
  assertInstalled(targetDir, [
    '@plughub_/email',
    '@plughub_/email-hono',
    '@plughub_/provider-email-smtp',
    'hono',
    '@hono/node-server',
    'zod',
    'nodemailer',
  ])
  runFixtureScript(targetDir, ['run', 'build'])
  runFixtureScript(targetDir, ['run', 'typecheck'])
  runFixtureScript(targetDir, ['test'])

  writeFileSync(
    join(targetDir, 'guardrails.mjs'),
    `import assert from 'node:assert/strict'
import { EmailError } from '@plughub_/email'
import { createApp } from './dist/app.js'

const validInput = {
  from: { address: 'sender@example.com' },
  to: [{ address: 'recipient@example.com' }],
  subject: 'Hello',
  text: 'Generated guardrail test.',
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const unhandled = []
process.on('unhandledRejection', (reason) => {
  unhandled.push(reason)
})
const withDeadline = (promise, label, ms = 3000) => {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out waiting for ' + label)), ms)
    }),
  ]).finally(() => clearTimeout(timer))
}
const okResult = (id) => ({ id, status: 'sent', createdAt: new Date().toISOString() })
function post(app, input, extra = {}) {
  return app.request('/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
    ...extra,
  })
}
function chunkedPost(app, payload, chunkSize, delayMs, extra = {}) {
  const chunks = []
  for (let index = 0; index < payload.length; index += chunkSize) {
    chunks.push(payload.slice(index, index + chunkSize))
  }
  const encoder = new TextEncoder()
  let next = 0
  let pulls = 0
  let canceled = false
  let firstPullResolve
  const firstPull = new Promise((resolve) => {
    firstPullResolve = resolve
  })
  let cancelResolve
  const canceledPromise = new Promise((resolve) => {
    cancelResolve = resolve
  })
  const stream = new ReadableStream({
    async pull(controller) {
      pulls += 1
      if (firstPullResolve) {
        firstPullResolve()
        firstPullResolve = undefined
      }
      try {
        if (delayMs > 0) await delay(delayMs)
        if (next >= chunks.length) {
          controller.close()
          return
        }
        controller.enqueue(encoder.encode(chunks[next]))
        next += 1
      } catch {
        // The stream was cancelled while a chunk was being produced.
      }
    },
    cancel() {
      canceled = true
      cancelResolve()
    },
  })
  const promise = app.request('/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' },
    body: stream,
    duplex: 'half',
    ...extra,
  })
  return {
    promise,
    firstPull,
    canceledPromise,
    get pulls() {
      return pulls
    },
    get canceled() {
      return canceled
    },
  }
}

const healthyService = {
  sendEmail: async () => okResult('fake-1'),
  getEmailStatus: async () => undefined,
}
const baseApp = createApp(healthyService, {
  maxBodyBytes: 4096,
  requestTimeoutMs: 1000,
  maxConcurrentRequests: 2,
})
const health = await baseApp.request('/health')
assert.equal(health.status, 200)
assert.deepEqual(await health.json(), { ok: true })
const accepted = await withDeadline(post(baseApp, validInput), 'normal upload')
assert.equal(accepted.status, 202)
assert.equal((await accepted.json()).id, 'fake-1')

const tinyApp = createApp(healthyService, {
  maxBodyBytes: 64,
  requestTimeoutMs: 1000,
  maxConcurrentRequests: 2,
})
const oversized = await withDeadline(
  tinyApp.request('/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...validInput, marker: 'PRIVATE_BODY_MARKER_'.repeat(20) }),
  }),
  'fixed oversized upload',
)
assert.equal(oversized.status, 413)
const oversizedText = await oversized.text()
assert.equal(JSON.parse(oversizedText).error.code, 'payload_too_large')
assert.equal(oversizedText.includes('PRIVATE_BODY_MARKER_'), false)

const smallPayload = JSON.stringify({
  from: { address: 'a@b.co' },
  to: [{ address: 'c@d.co' }],
  subject: 'x',
})
const bodyApp = createApp(healthyService, {
  maxBodyBytes: 128,
  requestTimeoutMs: 1000,
  maxConcurrentRequests: 1,
})
const bigPayload = JSON.stringify({
  ...validInput,
  marker: 'PRIVATE_BODY_MARKER_'.repeat(20),
})
const chunkedOversized = chunkedPost(bodyApp, bigPayload, 16, 1)
const chunkedOversizedRes = await withDeadline(
  chunkedOversized.promise,
  'chunked oversized upload',
)
assert.equal(chunkedOversizedRes.status, 413)
assert.equal((await chunkedOversizedRes.json()).error.code, 'payload_too_large')
assert.ok(
  chunkedOversized.pulls <= 12,
  'chunked body reads should stop near the cap, got pulls=' + chunkedOversized.pulls,
)
await delay(5)
assert.equal(chunkedOversized.canceled, true)

const malformed = await withDeadline(
  bodyApp.request('/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{not json',
  }),
  'malformed JSON body',
)
assert.equal(malformed.status, 400)
assert.equal((await malformed.json()).error.code, 'invalid_json')

const invalidInput = await withDeadline(post(bodyApp, { from: {} }), 'invalid input body')
assert.equal(invalidInput.status, 400)
assert.equal((await invalidInput.json()).error.code, 'invalid_request')

const normalChunked = chunkedPost(bodyApp, smallPayload, 8, 2)
const normalChunkedRes = await withDeadline(normalChunked.promise, 'normal chunked upload')
assert.equal(normalChunkedRes.status, 202)
assert.equal((await normalChunkedRes.json()).id, 'fake-1')

let slowSendCalls = 0
const slowUploadApp = createApp(
  {
    sendEmail: async () => {
      slowSendCalls += 1
      return okResult('slow')
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 70,
    maxConcurrentRequests: 1,
  },
)
const slowUpload = chunkedPost(slowUploadApp, JSON.stringify(validInput), 8, 15)
const slowUploadRes = await withDeadline(slowUpload.promise, 'slow chunked upload timeout', 2000)
assert.equal(slowUploadRes.status, 504)
assert.equal((await slowUploadRes.json()).error.code, 'request_timeout')
assert.equal(slowSendCalls, 0)
await withDeadline(slowUpload.canceledPromise, 'slow upload cancellation', 1000)
assert.equal(slowUpload.canceled, true)
await delay(20)
const afterSlowUpload = await withDeadline(
  post(slowUploadApp, validInput),
  'request after slow upload timeout',
)
assert.equal(afterSlowUpload.status, 202)

let providerCalls = 0
let providerSignal
let releaseProvider
const providerGate = new Promise((resolve) => {
  releaseProvider = resolve
})
let markProviderStarted
const providerStarted = new Promise((resolve) => {
  markProviderStarted = resolve
})
const uncooperativeApp = createApp(
  {
    sendEmail: async (_input, options) => {
      providerCalls += 1
      if (providerCalls === 1) {
        providerSignal = options && options.signal
        markProviderStarted()
        await providerGate
      }
      return okResult('provider-' + providerCalls)
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 50,
    maxConcurrentRequests: 1,
  },
)
const pendingFirst = post(uncooperativeApp, validInput)
await withDeadline(providerStarted, 'provider start')
const firstTimedOut = await withDeadline(pendingFirst, 'uncooperative provider timeout')
assert.equal(firstTimedOut.status, 504)
assert.equal((await firstTimedOut.json()).error.code, 'request_timeout')
assert.ok(providerSignal, 'provider should receive an AbortSignal')
assert.equal(providerSignal.aborted, true)
const busyDuringCleanup = await withDeadline(
  post(uncooperativeApp, validInput),
  'busy during provider cleanup',
)
assert.equal(busyDuringCleanup.status, 503)
assert.equal((await busyDuringCleanup.json()).error.code, 'server_busy')
assert.equal(providerCalls, 1)
releaseProvider()
await delay(20)
const afterCleanup = await withDeadline(
  post(uncooperativeApp, validInput),
  'request after provider cleanup',
)
assert.equal(afterCleanup.status, 202)
assert.equal(providerCalls, 2)

let lateSendCalls = 0
let rejectLateProvider
let markLateStarted
const lateStarted = new Promise((resolve) => {
  markLateStarted = resolve
})
const lateFailureApp = createApp(
  {
    sendEmail: async () => {
      lateSendCalls += 1
      if (lateSendCalls === 1) {
        markLateStarted()
        await new Promise((_, reject) => {
          rejectLateProvider = reject
        })
      }
      return okResult('late-' + lateSendCalls)
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 40,
    maxConcurrentRequests: 1,
  },
)
const originalConsoleError = console.error
console.error = () => {}
const latePromise = post(lateFailureApp, validInput)
await withDeadline(lateStarted, 'late rejection provider start')
const lateTimedOut = await withDeadline(latePromise, 'late rejection timeout')
assert.equal(lateTimedOut.status, 504)
const busyBeforeLateRejection = await withDeadline(
  post(lateFailureApp, validInput),
  'busy before late provider rejection',
)
assert.equal(busyBeforeLateRejection.status, 503)
rejectLateProvider(new Error('late provider failure'))
await delay(20)
const afterLateRejection = await withDeadline(
  post(lateFailureApp, validInput),
  'request after late provider rejection',
)
console.error = originalConsoleError
assert.equal(afterLateRejection.status, 202)
assert.equal(lateSendCalls, 2)

const abortReactiveCases = [
  {
    label: 'EmailError aborted on abort',
    arm: (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new EmailError('aborted', { code: 'aborted' })),
          { once: true },
        )
      }),
  },
  {
    label: 'generic rejection on abort',
    arm: (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted by signal')), {
          once: true,
        })
      }),
  },
  {
    label: 'resolution on abort',
    arm: (signal) =>
      new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve(okResult('resolved-after-abort')), {
          once: true,
        })
      }),
  },
]
for (const [index, testCase] of abortReactiveCases.entries()) {
  let sendCalls = 0
  let observedSignal
  const abortReactiveApp = createApp(
    {
      sendEmail: (_input, options) => {
        sendCalls += 1
        observedSignal = options?.signal
        if (sendCalls === 1) return testCase.arm(observedSignal)
        return Promise.resolve(okResult('after-abort-' + index))
      },
      getEmailStatus: async () => undefined,
    },
    {
      maxBodyBytes: 4096,
      requestTimeoutMs: 60,
      maxConcurrentRequests: 1,
    },
  )
  const timedOutRes = await withDeadline(
    post(abortReactiveApp, validInput),
    'timeout response for ' + testCase.label,
  )
  assert.equal(timedOutRes.status, 504, testCase.label + ' must return 504')
  assert.deepEqual(await timedOutRes.json(), {
    error: { code: 'request_timeout', message: 'Request exceeded the configured timeout' },
  })
  assert.ok(observedSignal, testCase.label + ' should receive an AbortSignal')
  assert.equal(observedSignal.aborted, true)
  assert.equal(observedSignal.reason?.message, 'Request timed out')
  await delay(20)
  const afterAbortReactiveTimeout = await withDeadline(
    post(abortReactiveApp, validInput),
    'request after ' + testCase.label,
  )
  assert.equal(afterAbortReactiveTimeout.status, 202)
  assert.equal(sendCalls, 2)
}

let clientAbortCalls = 0
let clientAbortSignal
let markClientAbortStarted
const clientAbortStarted = new Promise((resolve) => {
  markClientAbortStarted = resolve
})
const clientAbortApp = createApp(
  {
    sendEmail: (_input, options) => {
      clientAbortCalls += 1
      clientAbortSignal = options?.signal
      if (clientAbortCalls === 1) {
        markClientAbortStarted()
        return new Promise((_, reject) => {
          clientAbortSignal.addEventListener(
            'abort',
            () => reject(new EmailError('aborted', { code: 'aborted' })),
            { once: true },
          )
        })
      }
      return Promise.resolve(okResult('after-client-abort'))
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 2000,
    maxConcurrentRequests: 1,
  },
)
const clientAbortController = new AbortController()
const pendingClientAbort = post(clientAbortApp, validInput, {
  signal: clientAbortController.signal,
})
await withDeadline(clientAbortStarted, 'client abort service start')
clientAbortController.abort()
const clientAbortedRes = await withDeadline(pendingClientAbort, 'client abort response')
assert.equal(clientAbortedRes.status, 408)
assert.equal((await clientAbortedRes.json()).error.code, 'aborted')
assert.ok(clientAbortSignal)
assert.equal(clientAbortSignal.aborted, true)
assert.notEqual(clientAbortSignal.reason?.message, 'Request timed out')
await delay(20)
const afterClientAbort = await withDeadline(
  post(clientAbortApp, validInput),
  'request after client abort',
)
assert.equal(afterClientAbort.status, 202)
assert.equal(clientAbortCalls, 2)

let chunkedSendCalls = 0
const chunkedConcurrentApp = createApp(
  {
    sendEmail: async () => {
      chunkedSendCalls += 1
      return okResult('chunked-' + chunkedSendCalls)
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 2000,
    maxConcurrentRequests: 1,
  },
)
const firstChunked = chunkedPost(chunkedConcurrentApp, JSON.stringify(validInput), 8, 12)
await withDeadline(firstChunked.firstPull, 'first slow chunked upload starts')
const secondChunked = chunkedPost(chunkedConcurrentApp, JSON.stringify(validInput), 8, 12)
const secondChunkedRes = await withDeadline(secondChunked.promise, 'second chunked upload rejected')
assert.equal(secondChunkedRes.status, 503)
assert.equal((await secondChunkedRes.json()).error.code, 'server_busy')
assert.equal(secondChunked.pulls, 0)
const firstChunkedRes = await withDeadline(firstChunked.promise, 'first chunked upload completes')
assert.equal(firstChunkedRes.status, 202)
assert.equal((await firstChunkedRes.json()).id, 'chunked-1')
assert.equal(chunkedSendCalls, 1)

let abortedSendCalls = 0
const abortApp = createApp(
  {
    sendEmail: async () => {
      abortedSendCalls += 1
      return okResult('abort-' + abortedSendCalls)
    },
    getEmailStatus: async () => undefined,
  },
  {
    maxBodyBytes: 4096,
    requestTimeoutMs: 2000,
    maxConcurrentRequests: 1,
  },
)
const abortController = new AbortController()
const abortedUpload = chunkedPost(abortApp, JSON.stringify(validInput), 8, 15, {
  signal: abortController.signal,
})
await withDeadline(abortedUpload.firstPull, 'aborted upload starts')
abortController.abort()
const abortedRes = await withDeadline(abortedUpload.promise, 'aborted upload response')
assert.equal(abortedRes.status, 408)
assert.equal((await abortedRes.json()).error.code, 'aborted')
assert.equal(abortedSendCalls, 0)
await withDeadline(abortedUpload.canceledPromise, 'aborted upload cancellation', 1000)
assert.equal(abortedUpload.canceled, true)
await delay(20)
const afterAbort = await withDeadline(
  post(abortApp, validInput),
  'request after aborted upload',
)
assert.equal(afterAbort.status, 202)

await delay(20)
assert.equal(
  unhandled.length,
  0,
  'unexpected unhandled rejection: ' + String(unhandled[0]),
)
console.log('HTTP guardrail checks passed')
`,
  )
  const guardrails = run(process.execPath, ['guardrails.mjs'], { cwd: targetDir })
  assert.match(guardrails.stdout, /HTTP guardrail checks passed/)
  rmSync(join(targetDir, 'guardrails.mjs'), { force: true })

  await checkHttpServerRuntime(targetDir)
  console.log(
    '✓ Email HTTP opt-in scaffold: loopback server, guardrails, warnings, graceful shutdown',
  )
  return { projectDir, targetDir }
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

function spawnServer(targetDir, envOverrides) {
  const env = { ...process.env, ...envOverrides }
  delete env.BACKKIT_REGISTRY
  for (const key of [
    'HOST',
    'PORT',
    'MAX_BODY_BYTES',
    'REQUEST_TIMEOUT_MS',
    'MAX_CONCURRENT_REQUESTS',
    'SHUTDOWN_TIMEOUT_MS',
  ]) {
    if (!(key in envOverrides)) delete env[key]
  }
  const child = spawn(process.execPath, ['--env-file=.env', 'dist/main.js'], {
    cwd: targetDir,
    env,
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
      resolveExit(code)
    })
  })
  return {
    child,
    get output() {
      return output
    },
    get exited() {
      return exited
    },
    get exitCode() {
      return exitCode
    },
    exitPromise,
  }
}

async function waitForHealth(url, server, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (server.exited) {
      throw new Error(`server exited early with code ${server.exitCode}\n${server.output}`)
    }
    try {
      const response = await fetch(`${url}/health`)
      if (response.ok) {
        assert.deepEqual(await response.json(), { ok: true })
        return
      }
    } catch {
      // Server is still starting.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100))
  }
  throw new Error(`server did not become healthy at ${url}\n${server.output}`)
}

async function stopAndAssertCleanShutdown(server, signal, label) {
  if (server.exited) {
    throw new Error(`server exited before ${signal}\n${server.output}`)
  }
  server.child.kill(signal)
  const code = await Promise.race([
    server.exitPromise,
    new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error(`server did not exit after ${signal}\n${server.output}`)),
        5000,
      )
    }),
  ])
  assert.equal(code, 0, `${label} should exit cleanly on ${signal}\n${server.output}`)
  assert.match(server.output, new RegExp(`Received ${signal}; shutting down gracefully`))
}

async function checkHttpServerRuntime(targetDir) {
  const port = await getFreePort()
  const server = spawnServer(targetDir, {
    PORT: String(port),
    MAX_BODY_BYTES: '64',
  })
  try {
    await waitForHealth(`http://127.0.0.1:${port}`, server)
    assert.match(server.output, /Email HTTP scaffold warning/)
    assert.match(server.output, /SEC-02 remains open/)
    assert.match(
      server.output,
      new RegExp(`Email HTTP server listening on http://127\\.0\\.0\\.1:${port}`),
    )
    assert.doesNotMatch(server.output, /not a loopback address/)
    const oversized = await fetch(`http://127.0.0.1:${port}/emails`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ padding: 'x'.repeat(256) }),
    })
    assert.equal(oversized.status, 413)
    assert.equal((await oversized.json()).error.code, 'payload_too_large')
    await stopAndAssertCleanShutdown(server, 'SIGTERM', 'default loopback server')
    await assert.rejects(fetch(`http://127.0.0.1:${port}/health`))
  } finally {
    if (!server.exited) server.child.kill('SIGKILL')
  }

  const overridePort = await getFreePort()
  const overrideServer = spawnServer(targetDir, {
    HOST: '127.0.0.2',
    PORT: String(overridePort),
  })
  try {
    await waitForHealth(`http://127.0.0.2:${overridePort}`, overrideServer)
    assert.match(overrideServer.output, /WARNING: HOST="127\.0\.0\.2" is not a loopback address/)
    assert.match(overrideServer.output, /SEC-02 remains open/)
    await stopAndAssertCleanShutdown(overrideServer, 'SIGINT', 'non-loopback override server')
  } finally {
    if (!overrideServer.exited) overrideServer.child.kill('SIGKILL')
  }
}

function testOverwriteAndProviderSwitch() {
  const projectDir = join(workspace, 'overwrite-test')
  mkdirSync(projectDir, { recursive: true })
  const createdAt = '2026-01-01T00:00:00.000Z'
  writeFileSync(
    join(projectDir, 'backkit.json'),
    `${JSON.stringify(
      {
        version: '1.0.0',
        installed: { email: 'resend' },
        createdAt,
      },
      null,
      2,
    )}\n`,
  )
  const targetDir = join(projectDir, 'backend', 'email')

  runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'], { cwd: projectDir })
  assert.equal(readJson(join(targetDir, 'backkit.json')).provider, 'resend')

  const customPath = join(targetDir, 'custom-user-file.txt')
  const stalePath = join(targetDir, 'src', 'stale.ts')
  const userEnv = 'RESEND_API_KEY=user-configured-placeholder\n'
  writeFileSync(customPath, 'keep this user data\n')
  writeFileSync(stalePath, 'export const stale = true\n')
  writeFileSync(join(targetDir, '.env'), userEnv)
  chmodSync(join(targetDir, '.env'), 0o600)

  const refused = runCliExpectFailure(
    ['add', 'email', '--provider', 'resend', '--no-install', '--json'],
    { cwd: projectDir },
  )
  assert.equal(JSON.parse(refused.stderr).error.code, 'TARGET_EXISTS')
  assert.equal(readFileSync(customPath, 'utf8'), 'keep this user data\n')
  assert.equal(readFileSync(join(targetDir, '.env'), 'utf8'), userEnv)
  assert.equal(
    readdirSync(join(projectDir, 'backend')).filter((entry) => entry.includes('.backup-')).length,
    0,
  )

  const forced = JSON.parse(
    runCli(['add', 'email', '--provider', 'resend', '--force', '--no-install', '--json'], {
      cwd: projectDir,
    }).stdout,
  )
  assert.equal(forced.mode, 'in-process')
  assert.ok(forced.backupDir)
  assert.equal(dirname(forced.backupDir), join(projectDir, 'backend'))
  assert.match(basename(forced.backupDir), /^email\.backup-/)
  assert.equal(statSync(forced.backupDir).mode & 0o777, 0o700)
  assert.equal(
    readFileSync(join(forced.backupDir, 'custom-user-file.txt'), 'utf8'),
    'keep this user data\n',
  )
  assert.equal(
    readFileSync(join(forced.backupDir, 'src', 'stale.ts'), 'utf8'),
    'export const stale = true\n',
  )
  assert.equal(readFileSync(join(forced.backupDir, '.env'), 'utf8'), userEnv)
  assert.equal(existsSync(customPath), false)
  assert.equal(existsSync(stalePath), false)
  assert.equal(readFileSync(join(targetDir, '.env'), 'utf8'), userEnv)
  assertMode(statSync(join(targetDir, '.env')).mode & 0o777)
  assert.equal(existsSync(join(targetDir, '.env.bak')), false)
  assert.ok(forced.filesCopied.includes('backkit.json'))
  const rootMeta = readJson(join(projectDir, 'backkit.json'))
  assert.deepEqual(rootMeta.installed, { email: 'resend' })
  assert.equal(rootMeta.createdAt, createdAt)

  const guidanceRun = runCli(['add', 'email', '--provider', 'resend', '--force', '--no-install'], {
    cwd: projectDir,
  })
  assert.match(guidanceRun.stdout, /Previous target backed up to \.\/backend\/email\.backup-/)
  assert.match(guidanceRun.stdout, /Use the in-process email service/)
  assert.match(guidanceRun.stdout, /Use --http explicitly/)
  assert.doesNotMatch(guidanceRun.stdout, /Start the provider/)
  assert.doesNotMatch(guidanceRun.stdout, /npm run dev/)

  writeFileSync(join(targetDir, 'switch-custom.txt'), 'switch data\n')
  const preSwitchEnv = 'RESEND_API_KEY=pre-switch-placeholder\n'
  writeFileSync(join(targetDir, '.env'), preSwitchEnv)
  chmodSync(join(targetDir, '.env'), 0o600)
  const switched = JSON.parse(
    runCli(['add', 'email', '--provider', 'smtp', '--force', '--no-install', '--json'], {
      cwd: projectDir,
    }).stdout,
  )
  assert.equal(switched.mode, 'in-process')
  assert.ok(switched.backupDir)
  assert.equal(readFileSync(join(switched.backupDir, 'switch-custom.txt'), 'utf8'), 'switch data\n')
  assert.equal(readFileSync(join(switched.backupDir, '.env'), 'utf8'), preSwitchEnv)
  assert.equal(readFileSync(join(targetDir, '.env.bak'), 'utf8'), preSwitchEnv)
  const env = readFileSync(join(targetDir, '.env'), 'utf8')
  assert.match(env, /^SMTP_HOST=replace-me$/m)
  assert.doesNotMatch(env, /RESEND_API_KEY/)
  assertMode(statSync(join(targetDir, '.env')).mode & 0o777)
  assertMode(statSync(join(targetDir, '.env.bak')).mode & 0o777)
  assert.equal(readJson(join(targetDir, 'backkit.json')).provider, 'smtp')
  assert.deepEqual(readJson(join(projectDir, 'backkit.json')).installed, { email: 'smtp' })

  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    const failureProject = join(workspace, 'backup-failure')
    mkdirSync(failureProject, { recursive: true })
    runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'], {
      cwd: failureProject,
    })
    const failureTarget = join(failureProject, 'backend', 'email')
    writeFileSync(join(failureTarget, 'keep.txt'), 'must survive failed backup\n')
    const backendDir = join(failureProject, 'backend')
    chmodSync(backendDir, 0o555)
    try {
      const failedBackup = runCliExpectFailure(
        ['add', 'email', '--provider', 'resend', '--force', '--no-install', '--json'],
        { cwd: failureProject },
      )
      assert.equal(JSON.parse(failedBackup.stderr).error.code, 'BACKUP_FAILED')
      assert.equal(
        readFileSync(join(failureTarget, 'keep.txt'), 'utf8'),
        'must survive failed backup\n',
      )
      assert.equal(readdirSync(backendDir).filter((entry) => entry.includes('.backup-')).length, 0)
    } finally {
      chmodSync(backendDir, 0o755)
    }
  }

  console.log('✓ safe overwrite/backup and provider-switch env preservation checks passed')
}

function testMetadataWriteFailureRollback() {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    console.log('- metadata write failure rollback checks skipped as root')
    return
  }
  const projectDir = join(workspace, 'metadata-rollback')
  mkdirSync(projectDir, { recursive: true })
  const createdAt = '2026-01-01T00:00:00.000Z'
  const rootMetadataPath = join(projectDir, 'backkit.json')
  const originalRoot = `${JSON.stringify(
    {
      version: '1.0.0',
      installed: { email: 'resend' },
      createdAt,
      custom: 'keep',
    },
    null,
    2,
  )}\n`
  writeFileSync(rootMetadataPath, originalRoot)
  const targetDir = join(projectDir, 'backend', 'email')
  runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'], { cwd: projectDir })
  writeFileSync(join(targetDir, 'custom-user-file.txt'), 'keep on rollback\n')
  const userEnv = 'RESEND_API_KEY=user-placeholder\n'
  writeFileSync(join(targetDir, '.env'), userEnv)
  chmodSync(join(targetDir, '.env'), 0o600)

  chmodSync(rootMetadataPath, 0o444)
  let failed
  try {
    failed = runCliExpectFailure(
      ['add', 'email', '--provider', 'smtp', '--force', '--no-install', '--json'],
      { cwd: projectDir },
    )
  } finally {
    chmodSync(rootMetadataPath, 0o644)
  }
  const error = JSON.parse(failed.stderr).error
  assert.equal(error.code, 'METADATA_WRITE_FAILED')
  assert.match(error.message, /root backkit\.json/)
  assert.match(error.message, /Restored the previous target/)
  assert.equal(readFileSync(rootMetadataPath, 'utf8'), originalRoot)
  assert.equal(readJson(join(targetDir, 'backkit.json')).provider, 'resend')
  assert.equal(readFileSync(join(targetDir, '.env'), 'utf8'), userEnv)
  assert.equal(readFileSync(join(targetDir, 'custom-user-file.txt'), 'utf8'), 'keep on rollback\n')
  assert.equal(existsSync(join(targetDir, '.env.bak')), false)
  const backups = readdirSync(join(projectDir, 'backend')).filter((entry) =>
    entry.includes('.backup-'),
  )
  assert.equal(backups.length, 1)
  assert.equal(
    readFileSync(join(projectDir, 'backend', backups[0], 'custom-user-file.txt'), 'utf8'),
    'keep on rollback\n',
  )

  const retried = JSON.parse(
    runCli(['add', 'email', '--provider', 'smtp', '--force', '--no-install', '--json'], {
      cwd: projectDir,
    }).stdout,
  )
  assert.ok(retried.filesCopied.includes('backkit.json'))
  assert.equal(readJson(join(targetDir, 'backkit.json')).provider, 'smtp')
  assert.deepEqual(readJson(rootMetadataPath).installed, { email: 'smtp' })
  assert.equal(readJson(rootMetadataPath).custom, 'keep')
  assert.equal(readJson(rootMetadataPath).createdAt, createdAt)

  const freshProject = join(workspace, 'metadata-rollback-fresh')
  mkdirSync(freshProject, { recursive: true })
  const freshRootPath = join(freshProject, 'backkit.json')
  const freshRoot = `${JSON.stringify(
    {
      version: '1.0.0',
      installed: { storage: 's3' },
      createdAt,
    },
    null,
    2,
  )}\n`
  writeFileSync(freshRootPath, freshRoot)
  chmodSync(freshRootPath, 0o444)
  let freshFailed
  try {
    freshFailed = runCliExpectFailure(
      ['add', 'email', '--provider', 'resend', '--no-install', '--json'],
      {
        cwd: freshProject,
      },
    )
  } finally {
    chmodSync(freshRootPath, 0o644)
  }
  const freshError = JSON.parse(freshFailed.stderr).error
  assert.equal(freshError.code, 'METADATA_WRITE_FAILED')
  assert.match(freshError.message, /Removed the newly generated target/)
  assert.equal(readFileSync(freshRootPath, 'utf8'), freshRoot)
  assert.equal(existsSync(join(freshProject, 'backend', 'email')), false)
  assert.deepEqual(
    readdirSync(join(freshProject, 'backend')).filter((entry) => entry.includes('.backup-')),
    [],
  )

  const freshRetried = runCli(['add', 'email', '--provider', 'resend', '--no-install', '--json'], {
    cwd: freshProject,
  })
  assert.ok(JSON.parse(freshRetried.stdout).filesCopied.includes('backkit.json'))
  assert.equal(existsSync(join(freshProject, 'backend', 'email', 'src', 'email.ts')), true)
  assert.deepEqual(readJson(freshRootPath).installed, { storage: 's3', email: 'resend' })

  console.log('✓ root metadata write failure rolls back existing and fresh targets')
}

function copyEmailRegistry(destination) {
  cpSync(join(repoRoot, 'registry', 'email'), join(destination, 'email'), { recursive: true })
  return join(destination, 'email')
}

function mutateYaml(path, mutate) {
  const parsed = parseYaml(readFileSync(path, 'utf8'))
  mutate(parsed)
  writeFileSync(path, stringifyYaml(parsed))
}

function testMissingMetadataFailures() {
  const projectDir = join(workspace, 'metadata-negative')
  mkdirSync(projectDir, { recursive: true })
  const registryRoot = join(workspace, 'negative-registry')

  copyEmailRegistry(registryRoot)
  const capabilityPath = join(registryRoot, 'email', 'capability.yaml')
  const providerPath = join(registryRoot, 'email', 'providers', 'resend', 'provider.yaml')
  const originalCapability = readFileSync(capabilityPath, 'utf8')
  const originalProvider = readFileSync(providerPath, 'utf8')

  mutateYaml(capabilityPath, (manifest) => {
    delete manifest.packages
  })
  const missingCapability = runCliExpectFailure(
    ['add', 'email', '--provider', 'resend', '--no-install', '--json'],
    { cwd: projectDir, env: { BACKKIT_REGISTRY: registryRoot } },
  )
  const missingCapabilityError = JSON.parse(missingCapability.stderr).error
  assert.equal(missingCapabilityError.code, 'INVALID_REGISTRY_METADATA')
  assert.match(missingCapabilityError.message, /metadata.*missing.*packages|missing "packages"/i)
  assert.equal(existsSync(join(projectDir, 'backend', 'email')), false)

  writeFileSync(capabilityPath, originalCapability)
  mutateYaml(providerPath, (manifest) => {
    delete manifest.packages
  })
  const missingProvider = runCliExpectFailure(
    ['add', 'email', '--provider', 'resend', '--no-install', '--json'],
    { cwd: projectDir, env: { BACKKIT_REGISTRY: registryRoot } },
  )
  const missingProviderError = JSON.parse(missingProvider.stderr).error
  assert.equal(missingProviderError.code, 'INVALID_REGISTRY_METADATA')
  assert.match(missingProviderError.message, /provider.*packages/i)
  assert.equal(existsSync(join(projectDir, 'backend', 'email')), false)

  writeFileSync(providerPath, originalProvider)
  mutateYaml(providerPath, (manifest) => {
    manifest.packages.canonical.range = '^9.0.0'
  })
  const mismatchedRange = runCliExpectFailure(
    ['add', 'email', '--provider', 'resend', '--no-install', '--json'],
    { cwd: projectDir, env: { BACKKIT_REGISTRY: registryRoot } },
  )
  const mismatchedError = JSON.parse(mismatchedRange.stderr).error
  assert.equal(mismatchedError.code, 'INVALID_REGISTRY_METADATA')
  assert.match(mismatchedError.message, /does not match capability canonical range/i)
  assert.equal(existsSync(join(projectDir, 'backend', 'email')), false)

  writeFileSync(providerPath, originalProvider)
  mutateYaml(capabilityPath, (manifest) => {
    manifest.packages.integrations = []
  })
  const missingIntegration = runCliExpectFailure(
    ['add', 'email', '--provider', 'resend', '--http', '--no-install', '--json'],
    { cwd: projectDir, env: { BACKKIT_REGISTRY: registryRoot } },
  )
  const missingIntegrationError = JSON.parse(missingIntegration.stderr).error
  assert.equal(missingIntegrationError.code, 'INVALID_REGISTRY_METADATA')
  assert.match(missingIntegrationError.message, /HTTP generation requires/)
  assert.equal(existsSync(join(projectDir, 'backend', 'email')), false)

  console.log('✓ missing/invalid registry package metadata fails clearly with no copy fallback')
}

function testStorageRegression() {
  const projectDir = join(workspace, 'storage-s3')
  mkdirSync(projectDir, { recursive: true })
  const targetDir = join(projectDir, 'backend', 'storage')
  const result = runCli(['add', 'storage', '--provider', 's3', '--no-install'], {
    cwd: projectDir,
  })
  assert.match(result.stdout, /Added storage \(s3\) to \.\/backend\/storage/)
  assert.match(result.stdout, /src\/index\.js/)
  assert.match(result.stdout, /README\.md/)
  assert.match(result.stdout, /legacy source-copy scaffold path/)
  assert.doesNotMatch(result.stdout, /Start the provider/)
  assert.doesNotMatch(result.stdout, /npm run dev/)

  assert.equal(existsSync(join(targetDir, 'src', 'index.ts')), true)
  assert.equal(existsSync(join(targetDir, 'src', 'config.ts')), true)
  assert.equal(existsSync(join(targetDir, 'README.md')), true)
  assert.equal(existsSync(join(targetDir, 'tests', 'smoke.test.ts')), true)
  const readme = readFileSync(join(targetDir, 'README.md'), 'utf8')
  assert.match(readme, /^# S3 Provider/)
  const env = readFileSync(join(targetDir, '.env'), 'utf8')
  assert.match(env, /^S3_ENDPOINT=http:\/\/localhost:9000$/m)
  assertMode(statSync(join(targetDir, '.env')).mode & 0o777)
  const pkg = readJson(join(targetDir, 'package.json'))
  assert.equal(pkg.name, 'plughub-backend-storage-s3')
  assert.equal(pkg.version, '0.2.0')
  assert.equal(pkg.private, true)
  assert.equal(pkg.prepack, undefined)
  assert.equal(pkg.scripts.dev, undefined)
  assert.equal(pkg.scripts.start, undefined)
  const meta = readJson(join(targetDir, 'backkit.json'))
  assert.equal(meta.mode, 'legacy-source-copy')
  assert.equal(meta.capability, 'storage')
  assert.equal(meta.provider, 's3')
  assert.equal(meta.capabilityVersion, '0.1.0')
  assert.equal(meta.providerVersion, '0.2.0')

  installFixture(targetDir, [])
  runFixtureScript(targetDir, ['run', 'build'])
  runFixtureScript(targetDir, ['run', 'typecheck'])
  runFixtureScript(targetDir, ['test'])
  console.log('✓ Storage S3 legacy source-copy scaffold regression: build, typecheck, tests pass')
}

async function main() {
  try {
    run('npm', ['--prefix', 'packages/core', 'run', 'build'], { cwd: repoRoot })
    run('npm', ['--prefix', 'apps/cli', 'run', 'build'], { cwd: repoRoot })
    if (!existsSync(cliBin)) {
      throw new Error(`CLI is not built at ${cliBin}`)
    }
    packPackage('packages/email', '@plughub_/email')
    packPackage('packages/email-hono', '@plughub_/email-hono')
    packPackage('registry/email/providers/resend', '@plughub_/provider-email-resend')
    packPackage('registry/email/providers/smtp', '@plughub_/provider-email-smtp')

    testCliBundleExclusions()
    testInProcessResend()
    await testHttpSmtp()
    testOverwriteAndProviderSwitch()
    testMetadataWriteFailureRollback()
    testMissingMetadataFailures()
    testStorageRegression()
    console.log('✓ scaffold checks complete')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}

await main()
