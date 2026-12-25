import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  discoverPublicPackages,
  providerManifestPath,
  readProviderManifestVersion,
} from './lib/packages.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rootLicense = readFileSync(join(repoRoot, 'LICENSE'))
const publicPackages = discoverPublicPackages(repoRoot)
const corePackage = publicPackages.find((entry) => entry.pkg.name === '@plughub_/core')
const sentinelName = '.plughub-stale-check.js'

const REPO_URL = 'git+https://github.com/tobechi-dev/plughub_.git'
const HOMEPAGE = 'https://github.com/tobechi-dev/plughub_#readme'
const BUGS_URL = 'https://github.com/tobechi-dev/plughub_/issues'
const LIBRARY_FILES = ['dist', 'LICENSE', 'CHANGELOG.md']
const PROVIDER_FILES = [
  'dist',
  'provider.yaml',
  '.env.example',
  'README.md',
  'CHANGELOG.md',
  'LICENSE',
]

if (!corePackage) {
  throw new Error('Could not find the public @plughub_/core package')
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 600_000,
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

function validatePublicPackage(entry) {
  const { dir, relativeDir, pkg } = entry
  const isProvider = entry.provider !== undefined
  const problems = []

  const requireString = (label, value) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      problems.push(`${relativeDir}: ${label} must be a non-empty string`)
    }
  }

  if (typeof pkg.name !== 'string' || !pkg.name.startsWith('@plughub_/')) {
    problems.push(`${relativeDir}: package name must use the @plughub_ scope`)
  }
  if (
    typeof pkg.version !== 'string' ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(pkg.version)
  ) {
    problems.push(`${relativeDir}: version must be valid semver`)
  }
  requireString('description', pkg.description)
  requireString('author', pkg.author)
  if (pkg.license !== 'Apache-2.0') problems.push(`${relativeDir}: license must be Apache-2.0`)
  if (pkg.repository?.type !== 'git' || pkg.repository?.url !== REPO_URL) {
    problems.push(`${relativeDir}: repository must point to ${REPO_URL}`)
  }
  if (pkg.homepage !== HOMEPAGE) problems.push(`${relativeDir}: homepage must be ${HOMEPAGE}`)
  if (pkg.bugs?.url !== BUGS_URL) problems.push(`${relativeDir}: bugs.url must be ${BUGS_URL}`)
  if (pkg.engines?.node !== '>=22.11') {
    problems.push(`${relativeDir}: engines.node must be >=22.11`)
  }
  if (pkg.publishConfig?.access !== 'public') {
    problems.push(`${relativeDir}: publishConfig.access must be public`)
  }
  if (pkg.main !== './dist/index.js') {
    problems.push(`${relativeDir}: main must be ./dist/index.js`)
  }
  if (pkg.types !== './dist/index.d.ts') {
    problems.push(`${relativeDir}: types must be ./dist/index.d.ts`)
  }
  const rootExport = pkg.exports?.['.']
  if (rootExport?.types !== './dist/index.d.ts' || rootExport?.import !== './dist/index.js') {
    problems.push(`${relativeDir}: exports["."] must expose types and import from dist`)
  }
  if (pkg.exports?.['./package.json'] !== './package.json') {
    problems.push(`${relativeDir}: exports["./package.json"] must be ./package.json`)
  }
  const expectsSideEffects = Boolean(pkg.bin)
  if (pkg.sideEffects !== expectsSideEffects) {
    problems.push(`${relativeDir}: sideEffects must be ${expectsSideEffects}`)
  }

  const files = Array.isArray(pkg.files) ? pkg.files : []
  if (files.length === 0) problems.push(`${relativeDir}: files must list the published entries`)
  const allowedFiles = isProvider ? PROVIDER_FILES : LIBRARY_FILES
  const missingFiles = allowedFiles.filter((file) => !files.includes(file))
  const extraFiles = files.filter((file) => !allowedFiles.includes(file))
  const duplicateFiles = files.filter((file, index) => files.indexOf(file) !== index)
  if (missingFiles.length > 0) {
    problems.push(`${relativeDir}: files must include ${missingFiles.join(', ')}`)
  }
  if (extraFiles.length > 0) {
    problems.push(`${relativeDir}: files contains unexpected entries: ${extraFiles.join(', ')}`)
  }
  if (duplicateFiles.length > 0) {
    problems.push(`${relativeDir}: files contains duplicate entries: ${duplicateFiles.join(', ')}`)
  }
  for (const file of files) {
    if (typeof file !== 'string' || file.length === 0) {
      problems.push(`${relativeDir}: files entries must be non-empty strings`)
      continue
    }
    const fullPath = join(dir, file.replace(/\/+$/, ''))
    if (!existsSync(fullPath)) {
      problems.push(`${relativeDir}: declared file "${file}" does not exist`)
    }
  }

  const licensePath = join(dir, 'LICENSE')
  if (!existsSync(licensePath) || !readFileSync(licensePath).equals(rootLicense)) {
    problems.push(`${relativeDir}: LICENSE is missing or differs from the root LICENSE`)
  }

  const changelogPath = join(dir, 'CHANGELOG.md')
  if (!existsSync(changelogPath)) {
    problems.push(`${relativeDir}: CHANGELOG.md is missing`)
  } else {
    const lines = readFileSync(changelogPath, 'utf8').split(/\r?\n/)
    if (lines[0] !== `# ${pkg.name}`) {
      problems.push(`${relativeDir}: CHANGELOG.md header must be "# ${pkg.name}"`)
    }
    const versionHeading = lines.find((line) => line.startsWith('## '))
    const changelogVersion = versionHeading?.slice(3).trim()
    if (changelogVersion !== pkg.version) {
      problems.push(
        `${relativeDir}: CHANGELOG.md top version ${changelogVersion ?? '(missing)'} does not match package.json version ${pkg.version}`,
      )
    }
  }

  if (typeof pkg.scripts?.build !== 'string' || pkg.scripts.build.length === 0) {
    problems.push(`${relativeDir}: scripts.build is required`)
  }
  if (typeof pkg.scripts?.prepack !== 'string' || pkg.scripts.prepack.length === 0) {
    problems.push(`${relativeDir}: scripts.prepack is required`)
  }

  if (isProvider) {
    const manifestPath = providerManifestPath(entry)
    if (!existsSync(manifestPath)) {
      problems.push(`${relativeDir}: provider.yaml is missing`)
    } else {
      try {
        const manifestVersion = readProviderManifestVersion(readFileSync(manifestPath, 'utf8'))
        if (manifestVersion !== pkg.version) {
          problems.push(
            `${relativeDir}: provider.yaml version ${manifestVersion} does not match package.json version ${pkg.version}`,
          )
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        problems.push(`${relativeDir}: provider.yaml: ${message}`)
      }
    }
  }

  return problems
}

function listSourceDistFiles(packageDir) {
  const srcDir = join(packageDir, 'src')
  const outputs = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }
      if (!entry.isFile() || !entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts'))
        continue
      const relPath = relative(srcDir, fullPath).split(sep).join('/')
      const base = relPath.slice(0, -3)
      outputs.push(`${base}.js`, `${base}.js.map`, `${base}.d.ts`, `${base}.d.ts.map`)
    }
  }
  walk(srcDir)
  return outputs
}

function shouldCopyRegistryPath(relPath) {
  const normalized = `/${relPath.split(sep).join('/')}`
  if (
    normalized.includes('/node_modules') ||
    normalized.includes('/dist') ||
    normalized.includes('/.turbo') ||
    normalized.includes('/tests') ||
    normalized.endsWith('/.env') ||
    normalized.endsWith('/core') ||
    normalized.includes('/.git')
  ) {
    return false
  }
  return true
}

function listRegistryFiles() {
  const registryRoot = join(repoRoot, 'registry')
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name)
      const relPath = relative(registryRoot, fullPath)
      if (!shouldCopyRegistryPath(relPath)) continue
      if (entry.isDirectory()) {
        walk(fullPath)
      } else if (entry.isFile()) {
        files.push(relPath.split(sep).join('/'))
      }
    }
  }
  walk(registryRoot)
  return files
}

function expectedDistFiles(entry) {
  const outputs = listSourceDistFiles(entry.dir)
  if (entry.relativeDir === 'apps/cli') {
    outputs.push(...listRegistryFiles().map((file) => `registry/${file}`))
  }
  return outputs.map((file) => `package/dist/${file}`)
}

function expectedTarballEntries(entry) {
  const expected = new Set(['package/package.json'])
  for (const declared of entry.pkg.files) {
    const clean = declared.replace(/\/+$/, '')
    const fullPath = join(entry.dir, clean)
    if (!existsSync(fullPath)) continue
    if (statSync(fullPath).isDirectory()) {
      if (clean === 'dist') {
        for (const distFile of expectedDistFiles(entry)) expected.add(distFile)
      }
      continue
    }
    expected.add(`package/${clean}`)
  }
  return expected
}

function listTarballEntries(tarball) {
  const result = run('tar', ['-tzf', tarball])
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^\.\//, ''))
    .filter((line) => !line.endsWith('/'))
    .sort()
}

function packPackage(entry, destination) {
  const sentinelPath = join(entry.dir, 'dist', sentinelName)
  mkdirSync(dirname(sentinelPath), { recursive: true })
  writeFileSync(sentinelPath, '// stale build artifact probe\n')

  try {
    const before = new Set(readdirSync(destination))
    run('pnpm', ['pack', '--pack-destination', destination], { cwd: entry.dir })
    const created = readdirSync(destination).filter(
      (name) => name.endsWith('.tgz') && !before.has(name),
    )
    assert.equal(created.length, 1, `expected one tarball for ${entry.pkg.name}`)
    assert.equal(
      existsSync(sentinelPath),
      false,
      `build did not clean dist for ${entry.pkg.name} before packing`,
    )
    return join(destination, created[0])
  } finally {
    if (existsSync(sentinelPath)) rmSync(sentinelPath, { force: true })
  }
}

function validatePackedPackage(entry, tarball) {
  const expected = expectedTarballEntries(entry)
  const actualEntries = listTarballEntries(tarball)
  const actual = new Set(actualEntries)
  const missing = [...expected].filter((file) => !actual.has(file)).sort()
  const unexpected = [...actual].filter((file) => !expected.has(file)).sort()
  if (missing.length > 0 || unexpected.length > 0) {
    const details = []
    if (missing.length > 0) details.push(`missing: ${missing.join(', ')}`)
    if (unexpected.length > 0) details.push(`unexpected: ${unexpected.join(', ')}`)
    throw new Error(
      `Tarball contents for ${entry.pkg.name} do not match the allowlist (${details.join('; ')})`,
    )
  }

  const packedPkg = JSON.parse(run('tar', ['-xOzf', tarball, 'package/package.json']).stdout)
  assert.equal(packedPkg.name, entry.pkg.name)
  assert.equal(packedPkg.version, entry.pkg.version)
  assert.equal(packedPkg.description, entry.pkg.description)
  assert.equal(packedPkg.license, 'Apache-2.0')
  assert.equal(packedPkg.author, entry.pkg.author)
  assert.equal(packedPkg.repository?.url, entry.pkg.repository.url)
  assert.equal(packedPkg.homepage, entry.pkg.homepage)
  assert.equal(packedPkg.bugs?.url, entry.pkg.bugs.url)
  assert.equal(packedPkg.engines?.node, entry.pkg.engines.node)
  assert.equal(packedPkg.sideEffects, entry.pkg.sideEffects)
  assert.deepEqual(packedPkg.exports, entry.pkg.exports)
  assert.deepEqual(packedPkg.files, entry.pkg.files)
  assert.equal(packedPkg.publishConfig?.access, 'public')

  if (entry.relativeDir === 'apps/cli') {
    assert.notEqual(
      packedPkg.dependencies?.['@plughub_/core'],
      'workspace:*',
      'packed CLI must not depend on workspace:*',
    )
    assert.equal(
      packedPkg.dependencies?.['@plughub_/core'],
      corePackage.pkg.version,
      'packed CLI must depend on the matching @plughub_/core version',
    )
  }
}

function createSmokeScript(packageVersions, providerVersions) {
  return `import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseManifest } from '@plughub_/core'
import {
  EmailError as ResendEmailError,
  SendEmailInputSchema,
  createEmailService as createResendService,
} from '@plughub_/provider-email-resend'
import {
  EmailError as SmtpEmailError,
  createEmailService as createSmtpService,
} from '@plughub_/provider-email-smtp'
import {
  StorageError,
  createStorageService,
} from '@plughub_/provider-storage-s3'

const expectedPackageVersions = ${JSON.stringify(packageVersions)}
const expectedProviderVersions = ${JSON.stringify(providerVersions)}

const consumerDir = dirname(fileURLToPath(import.meta.url))
const nodeModules = join(consumerDir, 'node_modules')
for (const [name, version] of Object.entries(expectedPackageVersions)) {
  const packageDir = join(nodeModules, ...name.split('/'))
  const installed = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
  assert.equal(installed.name, name)
  assert.equal(installed.version, version)
  assert.equal(installed.engines?.node, '>=22.11')
  assert.equal(existsSync(join(packageDir, 'LICENSE')), true, 'missing LICENSE for ' + name)
}

assert.equal(typeof parseManifest, 'function')
assert.equal(SendEmailInputSchema.safeParse({
  from: { address: 'sender@example.com' },
  to: [{ address: 'recipient@example.com' }],
  subject: 'Smoke test',
  text: 'Hello',
}).success, true)

assert.throws(
  () => createResendService({ apiKey: '' }),
  (error) => error instanceof ResendEmailError && error.code === 'configuration_error',
)
assert.throws(
  () => createSmtpService({ host: '', port: 0, user: '', password: '' }),
  (error) => error instanceof SmtpEmailError && error.code === 'configuration_error',
)
assert.throws(
  () => createStorageService({
    endpoint: 'ftp://127.0.0.1',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
  }),
  (error) => error instanceof StorageError && error.code === 'configuration_error',
)

const resend = createResendService({ apiKey: 're_placeholder' })
assert.equal(typeof resend.sendEmail, 'function')
const smtp = createSmtpService({ host: 'localhost', port: 587, user: 'user', password: 'pass' })
assert.equal(typeof smtp.sendEmail, 'function')
const storage = createStorageService({
  endpoint: 'http://127.0.0.1:9000',
  accessKeyId: 'test-key',
  secretAccessKey: 'test-secret',
})
assert.equal(typeof storage.uploadFile, 'function')
assert.equal(typeof storage.getDownloadUrl, 'function')
assert.equal(typeof storage.deleteFile, 'function')
storage.close()

const cliRoot = new URL('./node_modules/@plughub_/backkit/', import.meta.url)
const cliBin = fileURLToPath(new URL('./dist/index.js', cliRoot))
const cliPkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', cliRoot)), 'utf8'))
const cliEnv = { ...process.env }
delete cliEnv.BACKKIT_REGISTRY
const versionResult = spawnSync(process.execPath, [cliBin, '--version'], {
  encoding: 'utf8',
  cwd: consumerDir,
  env: cliEnv,
})
assert.equal(versionResult.status, 0, versionResult.stderr)
assert.equal(versionResult.stdout.trim(), cliPkg.version)

const listResult = spawnSync(process.execPath, [cliBin, 'list', '--json'], {
  encoding: 'utf8',
  cwd: consumerDir,
  env: cliEnv,
})
assert.equal(listResult.status, 0, listResult.stderr)
const capabilities = JSON.parse(listResult.stdout)
assert.deepEqual(capabilities.map((item) => item.manifest.id).sort(), ['email', 'storage'])
const emailCapability = capabilities.find((item) => item.manifest.id === 'email')
const storageCapability = capabilities.find((item) => item.manifest.id === 'storage')
assert.deepEqual(
  Object.fromEntries(emailCapability.providers.map((provider) => [provider.id, provider.version])),
  expectedProviderVersions.email,
)
assert.deepEqual(
  Object.fromEntries(storageCapability.providers.map((provider) => [provider.id, provider.version])),
  expectedProviderVersions.storage,
)
`
}

function smokeInstallAndRun(tarballsByPackage) {
  const consumerDir = join(workRoot, 'consumer')
  mkdirSync(consumerDir, { recursive: true })
  const dependencies = {}
  for (const [name, tarball] of Object.entries(tarballsByPackage)) {
    dependencies[name] = `file:${tarball.replace(/\\/g, '/')}`
  }
  const consumerPkg = {
    name: 'plughub-consumer-smoke',
    private: true,
    type: 'module',
    dependencies,
    overrides: {
      '@plughub_/core': dependencies['@plughub_/core'],
    },
  }
  writeFileSync(join(consumerDir, 'package.json'), `${JSON.stringify(consumerPkg, null, 2)}\n`)

  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'], {
    cwd: consumerDir,
  })

  const installedCore = JSON.parse(
    readFileSync(join(consumerDir, 'node_modules', '@plughub_', 'core', 'package.json'), 'utf8'),
  )
  assert.equal(installedCore.engines?.node, '>=22.11')
  assert.equal(installedCore.sideEffects, false)

  const packageVersions = Object.fromEntries(
    publicPackages.map((entry) => [entry.pkg.name, entry.pkg.version]),
  )
  const providerVersions = {}
  for (const entry of publicPackages) {
    if (entry.provider === undefined) continue
    providerVersions[entry.capability] ??= {}
    providerVersions[entry.capability][entry.provider] = entry.pkg.version
  }

  writeFileSync(
    join(consumerDir, 'smoke.mjs'),
    createSmokeScript(packageVersions, providerVersions),
  )

  run(process.execPath, ['smoke.mjs'], { cwd: consumerDir })
}

const workRoot = mkdtempSync(join(tmpdir(), 'plughub-packages-'))

try {
  const metadataProblems = publicPackages.flatMap((entry) => validatePublicPackage(entry))
  if (metadataProblems.length > 0) {
    throw new Error(
      `Package metadata validation failed:\n${metadataProblems.map((problem) => `- ${problem}`).join('\n')}`,
    )
  }

  const tarballDir = join(workRoot, 'tarballs')
  mkdirSync(tarballDir, { recursive: true })
  const tarballsByPackage = {}

  for (const entry of publicPackages) {
    const tarball = packPackage(entry, tarballDir)
    validatePackedPackage(entry, tarball)
    tarballsByPackage[entry.pkg.name] = tarball
    console.log(`✓ packed and verified ${entry.pkg.name}@${entry.pkg.version}`)
  }

  smokeInstallAndRun(tarballsByPackage)
  console.log(
    `✓ consumer smoke install imported all ${publicPackages.length} packages and ran packed CLI checks`,
  )
} finally {
  rmSync(workRoot, { recursive: true, force: true })
}
