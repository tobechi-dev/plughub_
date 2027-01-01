import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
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
import { fileURLToPath, pathToFileURL } from 'node:url'
import semver from 'semver'
import {
  discoverPublicPackages,
  providerManifestPath,
  readProviderManifestVersion,
} from './lib/packages.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rootLicense = readFileSync(join(repoRoot, 'LICENSE'))
const publicPackages = discoverPublicPackages(repoRoot)
const packagesByName = new Map(publicPackages.map((entry) => [entry.pkg.name, entry]))
const corePackage = packagesByName.get('@plughub_/core')
const canonicalPackage = packagesByName.get('@plughub_/email')
const honoPackage = packagesByName.get('@plughub_/email-hono')
const cliPackage = packagesByName.get('@plughub_/backkit')
const sentinelName = '.plughub-stale-check.js'

const REPO_URL = 'git+https://github.com/tobechi-dev/plughub_.git'
const HOMEPAGE = 'https://github.com/tobechi-dev/plughub_#readme'
const BUGS_URL = 'https://github.com/tobechi-dev/plughub_/issues'
const LIBRARY_FILES = ['dist', 'README.md', 'LICENSE', 'CHANGELOG.md']
const LIBRARY_REQUIRED_FILES = ['dist', 'LICENSE', 'CHANGELOG.md']
const PROVIDER_FILES = [
  'dist',
  'provider.yaml',
  '.env.example',
  'README.md',
  'CHANGELOG.md',
  'LICENSE',
]
const EMAIL_PACKAGES_WITH_README = new Set(['@plughub_/email', '@plughub_/email-hono'])

if (!corePackage || !canonicalPackage || !honoPackage || !cliPackage) {
  throw new Error('Could not find all public Plughub packages')
}

const workRoot = mkdtempSync(join(tmpdir(), 'plughub-packages-'))
const tscBin = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc')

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

function runExpectFailure(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 120_000,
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

function assertExportShape(pkg, expectedSubpaths, relativeDir) {
  const exportKeys = Object.keys(pkg.exports ?? {})
  assert.deepEqual(
    [...exportKeys].sort(),
    [...expectedSubpaths].sort(),
    `${relativeDir}: unexpected export subpaths ${exportKeys.join(', ')}`,
  )
  for (const subpath of expectedSubpaths) {
    const value = pkg.exports?.[subpath]
    if (subpath === './package.json') {
      assert.equal(
        value,
        './package.json',
        `${relativeDir}: exports["./package.json"] must be ./package.json`,
      )
      continue
    }
    assert.equal(typeof value, 'object', `${relativeDir}: exports["${subpath}"] must be an object`)
    assert.deepEqual(
      Object.keys(value),
      ['types', 'import'],
      `${relativeDir}: exports["${subpath}"] must declare types before import only`,
    )
    for (const target of Object.values(value)) {
      assert.equal(typeof target, 'string')
      assert.ok(
        target.startsWith('./dist/'),
        `${relativeDir}: exports target must start with ./dist/`,
      )
      assert.ok(!target.includes('*'), `${relativeDir}: exports must not contain wildcard targets`)
      assert.notEqual(target, './dist/', `${relativeDir}: exports must not expose dist root`)
    }
  }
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

  try {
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
    const expectedSubpaths =
      pkg.name === '@plughub_/email'
        ? ['.', './provider', './package.json']
        : ['.', './package.json']
    try {
      assertExportShape(pkg, expectedSubpaths, relativeDir)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error))
    }
    if (pkg.name === '@plughub_/email') {
      const providerExport = pkg.exports?.['./provider']
      if (
        providerExport?.types !== './dist/provider.d.ts' ||
        providerExport?.import !== './dist/provider.js'
      ) {
        problems.push(
          `${relativeDir}: exports["./provider"] must expose dist/provider types and import`,
        )
      }
    }
    const expectsSideEffects = Boolean(pkg.bin)
    if (pkg.sideEffects !== expectsSideEffects) {
      problems.push(`${relativeDir}: sideEffects must be ${expectsSideEffects}`)
    }

    const files = Array.isArray(pkg.files) ? pkg.files : []
    if (files.length === 0) problems.push(`${relativeDir}: files must list the published entries`)
    const allowedFiles = isProvider ? PROVIDER_FILES : LIBRARY_FILES
    const requiredFiles = isProvider
      ? PROVIDER_FILES
      : EMAIL_PACKAGES_WITH_README.has(pkg.name)
        ? LIBRARY_FILES
        : LIBRARY_REQUIRED_FILES
    const missingFiles = requiredFiles.filter((file) => !files.includes(file))
    const extraFiles = files.filter((file) => !allowedFiles.includes(file))
    const duplicateFiles = files.filter((file, index) => files.indexOf(file) !== index)
    if (missingFiles.length > 0) {
      problems.push(`${relativeDir}: files must include ${missingFiles.join(', ')}`)
    }
    if (extraFiles.length > 0) {
      problems.push(`${relativeDir}: files contains unexpected entries: ${extraFiles.join(', ')}`)
    }
    if (duplicateFiles.length > 0) {
      problems.push(
        `${relativeDir}: files contains duplicate entries: ${duplicateFiles.join(', ')}`,
      )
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

    // Package-specific dependency and surface policy.
    if (pkg.name === '@plughub_/email') {
      if (Object.keys(pkg.dependencies ?? {}).join(',') !== 'zod') {
        problems.push(`${relativeDir}: runtime dependencies must be exactly zod`)
      }
      if (
        typeof pkg.dependencies?.zod !== 'string' ||
        semver.validRange(pkg.dependencies.zod) === null
      ) {
        problems.push(`${relativeDir}: zod dependency must be an explicit semver range`)
      }
    }
    if (pkg.name === '@plughub_/email-hono') {
      if (
        Object.keys(pkg.dependencies ?? {})
          .sort()
          .join(',') !== '@plughub_/email,hono'
      ) {
        problems.push(
          `${relativeDir}: runtime dependencies must be exactly @plughub_/email and hono`,
        )
      }
      if (pkg.dependencies?.['@plughub_/email'] !== 'workspace:^') {
        problems.push(`${relativeDir}: @plughub_/email must use workspace:^ during development`)
      }
      const readme = existsSync(join(dir, 'README.md'))
        ? readFileSync(join(dir, 'README.md'), 'utf8')
        : ''
      if (!readme.includes('SEC-02') || !/not .*production-hardened/i.test(readme)) {
        problems.push(
          `${relativeDir}: README must carry the SEC-02 not-production-hardened warning`,
        )
      }
    }
    if (isProvider && entry.capability === 'email') {
      if (pkg.dependencies?.['@plughub_/email'] !== 'workspace:^') {
        problems.push(`${relativeDir}: must depend on @plughub_/email using workspace:^`)
      }
      for (const forbidden of ['hono', '@hono/node-server']) {
        if (pkg.dependencies?.[forbidden] || pkg.devDependencies?.[forbidden]) {
          problems.push(`${relativeDir}: forbidden dependency ${forbidden}`)
        }
      }
      for (const scriptName of ['dev', 'start']) {
        if (pkg.scripts?.[scriptName]) {
          problems.push(`${relativeDir}: must not declare a ${scriptName} script`)
        }
      }
      const readme = existsSync(join(dir, 'README.md'))
        ? readFileSync(join(dir, 'README.md'), 'utf8')
        : ''
      if (!readme.includes('SEC-02')) {
        problems.push(`${relativeDir}: README must carry the SEC-02 warning`)
      }
      const allowedProviderDeps = new Set(['@plughub_/email', 'zod', 'nodemailer'])
      for (const dep of Object.keys(pkg.dependencies ?? {})) {
        if (!allowedProviderDeps.has(dep)) {
          problems.push(`${relativeDir}: unexpected runtime dependency ${dep}`)
        }
      }
    }
    if (pkg.name === '@plughub_/backkit') {
      for (const forbidden of [
        '@plughub_/email',
        '@plughub_/email-hono',
        '@plughub_/provider-email-resend',
        '@plughub_/provider-email-smtp',
        'hono',
        '@hono/node-server',
      ]) {
        if (pkg.dependencies?.[forbidden] || pkg.devDependencies?.[forbidden]) {
          problems.push(`${relativeDir}: CLI must not depend on ${forbidden}`)
        }
      }
    }
    for (const [dep, range] of Object.entries(pkg.dependencies ?? {})) {
      if (typeof range === 'string' && range.startsWith('workspace:')) {
        const allowed =
          (pkg.name === '@plughub_/backkit' && dep === '@plughub_/core') ||
          (pkg.name === '@plughub_/email-hono' && dep === '@plughub_/email') ||
          (isProvider && entry.capability === 'email' && dep === '@plughub_/email')
        if (!allowed) {
          problems.push(`${relativeDir}: dependency ${dep} must not use workspace protocol`)
        }
      }
    }
    for (const [dep, range] of Object.entries(pkg.devDependencies ?? {})) {
      if (typeof range === 'string' && range.startsWith('workspace:')) {
        problems.push(`${relativeDir}: devDependency ${dep} must not use workspace protocol`)
      }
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
  } catch (error) {
    problems.push(`${relativeDir}: ${error instanceof Error ? error.message : String(error)}`)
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
      if (
        !entry.isFile() ||
        !entry.name.endsWith('.ts') ||
        entry.name.endsWith('.test.ts') ||
        entry.name.endsWith('.d.ts')
      )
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
  if (normalized.includes('/registry/email/shared') || normalized.includes('/email/shared')) {
    return false
  }
  if (/(?:^|\/)email\/providers\/[^/]+\/src(?:\/|$)/.test(normalized)) return false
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
    // Run the package's clean build script, then pack with pnpm (which rewrites
    // workspace: ranges to concrete semver) without lifecycle scripts. This
    // exercises the same clean-build behavior as prepack without nested
    // package-manager startup, which is unreliable on constrained CI runtimes.
    run('npm', ['run', 'build'], { cwd: entry.dir })
    run('pnpm', ['pack', '--pack-destination', destination], {
      cwd: entry.dir,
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

function validatePackedManifestPolicy(entry, packedPkg) {
  const label = `${entry.pkg.name} packed manifest`
  const depFields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
  for (const field of depFields) {
    for (const [dep, range] of Object.entries(packedPkg[field] ?? {})) {
      if (typeof range === 'string' && range.startsWith('workspace:')) {
        throw new Error(`${label}: ${field}.${dep} leaks workspace range "${range}"`)
      }
    }
  }

  const canonicalVersion = canonicalPackage.pkg.version
  const expectedCanonicalRange = `^${canonicalVersion}`

  if (entry.pkg.name === '@plughub_/email') {
    const deps = Object.keys(packedPkg.dependencies ?? {})
    if (deps.join(',') !== 'zod') {
      throw new Error(`${label}: runtime dependencies must be exactly zod (got ${deps.join(', ')})`)
    }
    if (semver.validRange(packedPkg.dependencies.zod) === null) {
      throw new Error(`${label}: zod dependency is not a valid concrete range`)
    }
    if (!packedPkg.exports?.['./provider']) {
      throw new Error(`${label}: ./provider export is required`)
    }
    if (!Array.isArray(packedPkg.files) || !packedPkg.files.includes('README.md')) {
      throw new Error(`${label}: README.md must be published`)
    }
  }

  if (entry.pkg.name === '@plughub_/email-hono') {
    const deps = Object.keys(packedPkg.dependencies ?? {}).sort()
    if (deps.join(',') !== '@plughub_/email,hono') {
      throw new Error(`${label}: runtime dependencies must be exactly @plughub_/email and hono`)
    }
    if (packedPkg.dependencies['@plughub_/email'] !== expectedCanonicalRange) {
      throw new Error(
        `${label}: @plughub_/email must resolve to ${expectedCanonicalRange} (got ${packedPkg.dependencies['@plughub_/email']})`,
      )
    }
    if (packedPkg.dependencies.hono === undefined) {
      throw new Error(`${label}: hono dependency is missing`)
    }
  }

  if (entry.provider !== undefined && entry.capability === 'email') {
    const canonicalRange = packedPkg.dependencies?.['@plughub_/email']
    if (typeof canonicalRange !== 'string' || canonicalRange.trim() === '') {
      throw new Error(`${label}: must declare @plughub_/email dependency`)
    }
    if (canonicalRange !== expectedCanonicalRange) {
      throw new Error(
        `${label}: @plughub_/email must resolve to ${expectedCanonicalRange} (got ${canonicalRange})`,
      )
    }
    if (semver.validRange(canonicalRange) === null) {
      throw new Error(`${label}: @plughub_/email range is not valid semver`)
    }
    for (const forbidden of ['hono', '@hono/node-server']) {
      if (packedPkg.dependencies?.[forbidden] || packedPkg.devDependencies?.[forbidden]) {
        throw new Error(`${label}: forbidden dependency ${forbidden}`)
      }
    }
    if (packedPkg.scripts?.dev || packedPkg.scripts?.start) {
      throw new Error(`${label}: provider must not declare dev/start scripts`)
    }
  }

  if (entry.provider === undefined && entry.pkg.name !== '@plughub_/backkit') {
    for (const forbidden of ['hono', '@hono/node-server']) {
      if (entry.pkg.name === '@plughub_/email' || entry.pkg.name === '@plughub_/core') {
        if (packedPkg.dependencies?.[forbidden]) {
          throw new Error(`${label}: forbidden dependency ${forbidden}`)
        }
      }
    }
  }

  if (entry.pkg.name === '@plughub_/backkit') {
    if (packedPkg.dependencies?.['@plughub_/core'] !== corePackage.pkg.version) {
      throw new Error(
        `${label}: @plughub_/core must resolve to ${corePackage.pkg.version} (got ${packedPkg.dependencies?.['@plughub_/core']})`,
      )
    }
    for (const forbidden of [
      '@plughub_/email',
      '@plughub_/email-hono',
      '@plughub_/provider-email-resend',
      '@plughub_/provider-email-smtp',
      'hono',
      '@hono/node-server',
    ]) {
      if (packedPkg.dependencies?.[forbidden] || packedPkg.devDependencies?.[forbidden]) {
        throw new Error(`${label}: CLI must not depend on ${forbidden}`)
      }
    }
  }
}

function scanTarballSafety(entry, tarball, entries) {
  for (const file of entries) {
    const segments = file.split('/')
    if (segments.includes('node_modules')) {
      throw new Error(`${entry.pkg.name} tarball includes node_modules: ${file}`)
    }
    if (segments.includes('tests')) {
      throw new Error(`${entry.pkg.name} tarball includes tests: ${file}`)
    }
    if (segments.includes('.env') || segments.includes('.env.bak')) {
      throw new Error(`${entry.pkg.name} tarball includes env file: ${file}`)
    }
    if (/\.test\.[cm]?[jt]sx?$/.test(file)) {
      throw new Error(`${entry.pkg.name} tarball includes a test file: ${file}`)
    }
    if (file.includes('/examples/')) {
      throw new Error(`${entry.pkg.name} tarball includes examples: ${file}`)
    }
    if (file.includes('/registry/email/shared/')) {
      throw new Error(`${entry.pkg.name} tarball includes shared email runtime: ${file}`)
    }
    if (/\/registry\/email\/providers\/[^/]+\/src\//.test(file)) {
      throw new Error(`${entry.pkg.name} tarball includes Email provider source: ${file}`)
    }
  }

  const contents = run('tar', ['-xOzf', tarball]).stdout
  const secretPatterns = [
    /re_[A-Za-z0-9_-]{24,}/,
    /AKIA[0-9A-Z]{16}/,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  ]
  for (const pattern of secretPatterns) {
    if (pattern.test(contents)) {
      throw new Error(
        `${entry.pkg.name} tarball contains a secret-shaped string matching ${pattern}`,
      )
    }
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

  validatePackedManifestPolicy(entry, packedPkg)
  scanTarballSafety(entry, tarball, actualEntries)

  if (entry.relativeDir === 'apps/cli') {
    assert.ok(
      actual.has('package/dist/registry/email/capability.yaml'),
      'packed CLI must include Email capability metadata',
    )
    assert.ok(
      actual.has('package/dist/registry/email/providers/resend/provider.yaml'),
      'packed CLI must include Resend provider metadata',
    )
    assert.ok(
      actual.has('package/dist/registry/storage/providers/s3/src/index.ts'),
      'packed CLI must keep the legacy Storage source-copy provider',
    )
    for (const file of actual) {
      assert.ok(!file.includes('/registry/email/shared/'), `packed CLI must exclude ${file}`)
      assert.ok(
        !/\/registry\/email\/providers\/[^/]+\/src\//.test(file),
        `packed CLI must exclude Email provider source ${file}`,
      )
    }
  }

  return packedPkg
}

function createConsumer(name, dependencies, options = {}) {
  const dir = join(workRoot, `consumer-${name}`)
  mkdirSync(dir, { recursive: true })
  const consumerPkg = {
    name: `plughub-consumer-${name}`,
    private: true,
    type: 'module',
    dependencies,
    devDependencies: {
      '@types/node': '^26.6.12',
      ...(options.devDependencies ?? {}),
    },
    ...(options.overrides ? { overrides: options.overrides } : {}),
  }
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(consumerPkg, null, 2)}\n`)
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'], {
    cwd: dir,
  })
  return dir
}

function installedPackage(consumerDir, name) {
  return JSON.parse(
    readFileSync(join(consumerDir, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'),
  )
}

function assertInstalled(consumerDir, names) {
  for (const name of names) {
    const pkg = installedPackage(consumerDir, name)
    assert.equal(pkg.name, name)
    if (name.startsWith('@plughub_/')) {
      assert.equal(pkg.engines?.node, '>=22.11')
      assert.equal(
        existsSync(join(consumerDir, 'node_modules', ...name.split('/'), 'LICENSE')),
        true,
        `missing LICENSE for ${name}`,
      )
    }
  }
}

function assertAbsent(consumerDir, names) {
  for (const name of names) {
    assert.equal(
      existsSync(join(consumerDir, 'node_modules', ...name.split('/'))),
      false,
      `${name} must not be installed in ${consumerDir}`,
    )
  }
}

function runConsumerScript(consumerDir, filename, source) {
  const path = join(consumerDir, filename)
  writeFileSync(path, source)
  return run(process.execPath, [path], { cwd: consumerDir })
}

function compileConsumer(consumerDir, source, file = 'consumer.ts') {
  writeFileSync(join(consumerDir, file), source)
  const tsconfig = {
    compilerOptions: {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      lib: ['ES2022', 'DOM'],
      strict: true,
      skipLibCheck: true,
      types: ['node'],
      noEmit: true,
    },
    include: [file],
  }
  writeFileSync(join(consumerDir, 'tsconfig.json'), `${JSON.stringify(tsconfig, null, 2)}\n`)
  run(process.execPath, [tscBin, '--project', join(consumerDir, 'tsconfig.json')], {
    cwd: consumerDir,
  })
}

function deleteDirectory(path) {
  if (existsSync(path)) rmSync(path, { recursive: true, force: true })
}

function listConsumerPackageNames(consumerDir) {
  const names = []
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('.')) continue
      const name = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.name.startsWith('@')) {
        walk(join(dir, entry.name), name)
      } else {
        names.push(name)
      }
    }
  }
  walk(join(consumerDir, 'node_modules'), '')
  return names
}

const tarballs = {}
const entriesByPackage = {}

function requireTarball(name) {
  const tarball = tarballs[name]
  if (!tarball) throw new Error(`Missing packed tarball for ${name}`)
  return `file:${tarball.split(sep).join('/')}`
}

function checkCanonicalOnly() {
  const dir = createConsumer('c1-canonical', {
    '@plughub_/email': requireTarball('@plughub_/email'),
  })

  const installed = installedPackage(dir, '@plughub_/email')
  assert.equal(installed.version, canonicalPackage.pkg.version)
  assert.deepEqual(Object.keys(installed.dependencies ?? {}), ['zod'])
  assert.equal(installed.exports?.['./provider']?.types, './dist/provider.d.ts')
  assertInstalled(dir, ['@plughub_/email', 'zod'])
  assertAbsent(dir, [
    'hono',
    '@hono/node-server',
    'nodemailer',
    '@plughub_/core',
    '@plughub_/backkit',
    '@plughub_/email-hono',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
  ])
  const installedNames = listConsumerPackageNames(dir)
  assert.ok(!installedNames.includes('hono'))
  assert.ok(!installedNames.includes('nodemailer'))
  assert.ok(!installedNames.includes('@plughub_/core'))
  assert.ok(!installedNames.includes('@plughub_/backkit'))

  const result = runConsumerScript(
    dir,
    'smoke.mjs',
    `import assert from 'node:assert/strict'
import * as root from '@plughub_/email'
import * as providerApi from '@plughub_/email/provider'
import { createInMemoryStore, createEmailServiceFromTransport, EmailError, isEmailError, SendEmailInputSchema } from '@plughub_/email'
import { createAdapter, formatAddress, createRequestSignal, runWithRetries, DEFAULT_TIMEOUT_MS, DEFAULT_RETRY_BASE_DELAY_MS, MAX_RETRY_DELAY_MS, boundedInteger } from '@plughub_/email/provider'

assert.equal(typeof createEmailServiceFromTransport, 'function')
assert.equal(typeof createInMemoryStore, 'function')
assert.equal(typeof createAdapter, 'function')
assert.equal(formatAddress({ address: 'a@example.com' }), 'a@example.com')
assert.equal(DEFAULT_TIMEOUT_MS, 10000)
assert.equal(DEFAULT_RETRY_BASE_DELAY_MS, 200)
assert.equal(MAX_RETRY_DELAY_MS, 5000)
assert.equal(boundedInteger({ min: 0, max: 2 }).parse(1), 1)
assert.equal(SendEmailInputSchema.safeParse({ from: { address: 'a@example.com' }, to: [{ address: 'b@example.com' }], subject: 'Hi', text: 'Body' }).success, true)
assert.equal('EmailError' in providerApi, false)
assert.equal('createInMemoryStore' in providerApi, false)
for (const internal of ['resolveEmailStore', 'computeRetryDelay', 'sleep', 'toOutgoingMail', 'normalizeSendOptions']) {
  assert.equal(internal in root, false, 'internal root export ' + internal)
  assert.equal(internal in providerApi, false, 'internal provider export ' + internal)
}
let sentMail
const service = createEmailServiceFromTransport({
  send: async (mail) => {
    sentMail = mail
    return { id: 'email-c1' }
  },
})
const result = await service.sendEmail({ from: { address: 'a@example.com' }, to: [{ address: 'b@example.com' }], subject: 'Hi', text: 'Body' })
assert.equal(result.id, 'email-c1')
assert.equal(result.status, 'sent')
assert.equal(sentMail.subject, 'Hi')
const record = await service.getEmailStatus('email-c1')
assert.equal(record?.status, 'sent')
const error = new EmailError('bad config', { code: 'configuration_error' })
assert.equal(isEmailError(error), true)
assert.equal(isEmailError({ code: 'configuration_error' }), false)

let deepRejected = false
try {
  await import('@plughub_/email/dist/index.js')
} catch (error) {
  deepRejected = error?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED'
}
assert.equal(deepRejected, true, 'deep dist import must be rejected by exports map')
console.log('C1 canonical-only checks passed')
`,
  )
  assert.match(result.stdout, /C1 canonical-only checks passed/)

  compileConsumer(
    dir,
    `import { createEmailServiceFromTransport, EmailError, type EmailService, type SendEmailInput } from '@plughub_/email'
import { createRequestSignal, runWithRetries, type Transport } from '@plughub_/email/provider'

const transport: Transport = { send: async () => ({ id: 'id' }) }
const service: EmailService = createEmailServiceFromTransport(transport)
const input: SendEmailInput = { from: { address: 'a@example.com' }, to: [{ address: 'b@example.com' }], subject: 'Hi', text: 'Body' }
void service.sendEmail(input)
const signal = createRequestSignal(undefined, 100)
void runWithRetries(async () => ({ id: 'id' }), { maxRetries: 0, retryBaseDelayMs: 200 })
const error = new EmailError('x', { code: 'configuration_error' })
void signal
void error
`,
  )

  writeFileSync(join(dir, 'deep-import.ts'), `import '@plughub_/email/dist/index.js'\n`)
  const tsconfigPath = join(dir, 'tsconfig.json')
  writeFileSync(
    tsconfigPath,
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          lib: ['ES2022', 'DOM'],
          strict: true,
          skipLibCheck: true,
          types: ['node'],
          noEmit: true,
        },
        include: ['consumer.ts', 'deep-import.ts'],
      },
      null,
      2,
    )}\n`,
  )
  const failed = runExpectFailure(process.execPath, [tscBin, '--project', tsconfigPath], {
    cwd: dir,
  })
  assert.match(`${failed.stdout}\n${failed.stderr}`, /deep-import\.ts/)

  // N2/N3 evidence: missing canonical dependency and duplicate-copy instanceof caveat.
  const missingCopy = join(workRoot, 'consumer-c1-missing-canonical')
  cpSync(dir, missingCopy, { recursive: true })
  deleteDirectory(join(missingCopy, 'node_modules', '@plughub_', 'email'))
  const missingResult = runExpectFailure(
    process.execPath,
    ['--input-type=module', '-e', "await import('@plughub_/email')"],
    { cwd: missingCopy },
  )
  assert.match(
    `${missingResult.stdout}\n${missingResult.stderr}`,
    /Cannot find package '@plughub_\/email'|ERR_MODULE_NOT_FOUND/,
  )

  const duplicateRoot = join(dir, 'duplicate-email-copy')
  cpSync(join(dir, 'node_modules', '@plughub_', 'email'), duplicateRoot, { recursive: true })
  runConsumerScript(
    dir,
    'duplicate-copy.mjs',
    `import assert from 'node:assert/strict'
import { EmailError, isEmailError } from '@plughub_/email'
const duplicate = await import(${JSON.stringify(pathToFileURL(join(duplicateRoot, 'dist', 'index.js')).href)})
const duplicateError = new duplicate.EmailError('duplicate copy', { code: 'invalid_request' })
assert.equal(duplicateError instanceof EmailError, false)
assert.equal(isEmailError(duplicateError), false, 'no structural fallback for duplicate copies')
console.log('N3 duplicate copy caveat confirmed')
`,
  )
  console.log(
    '✓ C1 canonical-only consumer: root + ./provider, NodeNext types, deep-import rejects, no extra runtime deps',
  )
}

function checkResendOnly() {
  const emailTarball = requireTarball('@plughub_/email')
  const dir = createConsumer(
    'c2-resend',
    { '@plughub_/provider-email-resend': requireTarball('@plughub_/provider-email-resend') },
    { overrides: { '@plughub_/email': emailTarball } },
  )
  const providerPkg = installedPackage(dir, '@plughub_/provider-email-resend')
  assert.equal(providerPkg.dependencies?.['@plughub_/email'], `^${canonicalPackage.pkg.version}`)
  assert.equal(providerPkg.scripts?.dev, undefined)
  assert.equal(providerPkg.scripts?.start, undefined)
  assertAbsent(dir, [
    'hono',
    '@hono/node-server',
    'nodemailer',
    '@plughub_/backkit',
    '@plughub_/core',
  ])
  assertInstalled(dir, ['@plughub_/provider-email-resend', '@plughub_/email', 'zod'])

  runConsumerScript(
    dir,
    'smoke.mjs',
    `import assert from 'node:assert/strict'
import * as provider from '@plughub_/provider-email-resend'
import * as canonical from '@plughub_/email'
import { DEFAULT_MAX_RETRIES } from '@plughub_/provider-email-resend'

assert.equal(provider.EmailError, canonical.EmailError)
assert.equal(provider.isEmailError, canonical.isEmailError)
assert.equal(DEFAULT_MAX_RETRIES, 2)
assert.equal('createServer' in provider, false)
assert.equal('isRetryableHttpStatus' in provider, false)
assert.equal('parseRetryAfter' in provider, false)
assert.equal(typeof provider.createEmailService, 'function')
assert.equal(typeof provider.createAdapter, 'function')
assert.equal(typeof provider.DEFAULT_TIMEOUT_MS, 'number')

assert.throws(
  () => provider.createEmailService({ apiKey: '' }),
  (error) => error instanceof canonical.EmailError && error.code === 'configuration_error' && canonical.isEmailError(error),
)

let calls = 0
globalThis.fetch = async (url, init) => {
  calls += 1
  assert.equal(String(url), 'https://api.resend.com/emails')
  assert.equal(init.headers.Authorization, 'Bearer re_placeholder')
  assert.equal(init.headers['Idempotency-Key'].length > 0, true)
  return new Response(JSON.stringify({ id: 'resend-c2' }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}
const service = provider.createEmailService({ apiKey: 're_placeholder', maxRetries: 0 })
const result = await service.sendEmail({
  from: { address: 'sender@example.com' },
  to: [{ address: 'recipient@example.com' }],
  subject: 'Hello',
  text: 'Body',
})
assert.equal(result.id, 'resend-c2')
assert.equal(result.status, 'sent')
assert.equal(calls, 1)
const record = await service.getEmailStatus('resend-c2')
assert.equal(record?.status, 'sent')

let deepRejected = false
try {
  await import('@plughub_/provider-email-resend/dist/index.js')
} catch (error) {
  deepRejected = error?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED'
}
assert.equal(deepRejected, true)
console.log('C2 Resend-only checks passed')
`,
  )
  compileConsumer(
    dir,
    `import { createEmailService, type ResendConfig, loadConfig } from '@plughub_/provider-email-resend'
import { EmailError, type EmailService } from '@plughub_/email'
const config: ResendConfig = { apiKey: 're_placeholder' }
const service: EmailService = createEmailService(config)
void service
const fromEnv = loadConfig({ RESEND_API_KEY: 're_placeholder' })
void fromEnv
const error = new EmailError('x', { code: 'configuration_error' })
void error
`,
  )
  console.log(
    '✓ C2 Resend-only consumer: transitive canonical, error identity, private HTTP retry, no Hono',
  )
  return dir
}

function checkSmtpOnly() {
  const emailTarball = requireTarball('@plughub_/email')
  const dir = createConsumer(
    'c3-smtp',
    { '@plughub_/provider-email-smtp': requireTarball('@plughub_/provider-email-smtp') },
    { overrides: { '@plughub_/email': emailTarball } },
  )
  const providerPkg = installedPackage(dir, '@plughub_/provider-email-smtp')
  assert.equal(providerPkg.dependencies?.['@plughub_/email'], `^${canonicalPackage.pkg.version}`)
  assert.equal(providerPkg.scripts?.dev, undefined)
  assert.equal(providerPkg.scripts?.start, undefined)
  assertAbsent(dir, ['hono', '@hono/node-server', '@plughub_/backkit', '@plughub_/core'])
  assertInstalled(dir, ['@plughub_/provider-email-smtp', '@plughub_/email', 'nodemailer', 'zod'])

  runConsumerScript(
    dir,
    'smoke.mjs',
    `import assert from 'node:assert/strict'
import * as provider from '@plughub_/provider-email-smtp'
import * as canonical from '@plughub_/email'

assert.equal(provider.EmailError, canonical.EmailError)
assert.equal(provider.isEmailError, canonical.isEmailError)
assert.equal(provider.DEFAULT_SMTP_MAX_RETRIES, 0)
assert.equal('createServer' in provider, false)
assert.equal('isRetryableHttpStatus' in provider, false)
assert.equal('parseRetryAfter' in provider, false)
assert.equal(typeof provider.createEmailService, 'function')
assert.equal(typeof provider.createNodemailerTransport, 'function')

assert.throws(
  () => provider.createEmailService({ host: '', port: 0, user: '', password: '' }),
  (error) => error instanceof canonical.EmailError && error.code === 'configuration_error' && canonical.isEmailError(error),
)
const service = provider.createEmailService({ host: 'localhost', port: 587, user: 'user', password: 'pass' })
assert.equal(typeof service.sendEmail, 'function')
assert.equal(typeof service.getEmailStatus, 'function')
assert.throws(
  () => provider.createEmailService({ host: 'localhost', port: 70000, user: 'user', password: 'pass' }),
  (error) => error instanceof canonical.EmailError && error.code === 'configuration_error',
)

let deepRejected = false
try {
  await import('@plughub_/provider-email-smtp/dist/index.js')
} catch (error) {
  deepRejected = error?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED'
}
assert.equal(deepRejected, true)
console.log('C3 SMTP-only checks passed')
`,
  )
  compileConsumer(
    dir,
    `import { createEmailService, type SmtpConfig, loadConfig } from '@plughub_/provider-email-smtp'
import { EmailError, type EmailService } from '@plughub_/email'
const config: SmtpConfig = { host: 'localhost', port: 587, user: 'user', password: 'pass' }
const service: EmailService = createEmailService(config)
void service
const fromEnv = loadConfig({ SMTP_HOST: 'localhost', SMTP_PORT: '587', SMTP_USER: 'user', SMTP_PASSWORD: 'pass' })
void fromEnv
const error = new EmailError('x', { code: 'configuration_error' })
void error
`,
  )
  console.log(
    '✓ C3 SMTP-only consumer: nodemailer isolated, zero-retry default, error identity, no Hono',
  )
}

function checkHonoOnly() {
  const deps = {
    '@plughub_/email': requireTarball('@plughub_/email'),
    '@plughub_/email-hono': requireTarball('@plughub_/email-hono'),
  }
  const dir = createConsumer('c4-hono-canonical', deps)
  const honoPkg = installedPackage(dir, '@plughub_/email-hono')
  assert.equal(honoPkg.dependencies?.['@plughub_/email'], `^${canonicalPackage.pkg.version}`)
  assertAbsent(dir, [
    '@hono/node-server',
    'nodemailer',
    '@plughub_/backkit',
    '@plughub_/core',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
  ])
  assertInstalled(dir, ['@plughub_/email', '@plughub_/email-hono', 'hono'])

  runConsumerScript(
    dir,
    'smoke.mjs',
    `import assert from 'node:assert/strict'
import * as honoModule from '@plughub_/email-hono'
import { Hono } from 'hono'

assert.equal('createEmailApp' in honoModule, true)
assert.equal('createServer' in honoModule, false)
assert.equal('serve' in honoModule, false)

const fakeService = {
  sendEmail: async (input) => ({
    id: 'hono-c4',
    status: 'sent',
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  getEmailStatus: async (id) => (id === 'hono-c4' ? {
    id: 'hono-c4',
    status: 'sent',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } : undefined),
}

const app = honoModule.createEmailApp(fakeService)
const health = await app.request('/health')
assert.equal(health.status, 200)
assert.deepEqual(await health.json(), { ok: true })

const created = await app.request('/emails', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ from: { address: 'a@example.com' }, to: [{ address: 'b@example.com' }], subject: 'Hi', text: 'Body' }),
})
assert.equal(created.status, 202)
assert.equal((await created.json()).id, 'hono-c4')

const malformed = await app.request('/emails', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })
assert.equal(malformed.status, 400)
const invalid = await app.request('/emails', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: { address: 'bad' } }) })
assert.equal(invalid.status, 400)
const found = await app.request('/emails/hono-c4')
assert.equal(found.status, 200)
const missing = await app.request('/emails/missing')
assert.equal(missing.status, 404)

const mounted = new Hono()
mounted.route('/email', honoModule.createEmailApp(fakeService))
const mountedHealth = await mounted.request('/email/health')
assert.equal(mountedHealth.status, 200)

let deepRejected = false
try {
  await import('@plughub_/email-hono/dist/index.js')
} catch (error) {
  deepRejected = error?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED'
}
assert.equal(deepRejected, true)
console.log('C4 Hono + canonical checks passed')
`,
  )
  compileConsumer(
    dir,
    `import { Hono } from 'hono'
import { createEmailApp } from '@plughub_/email-hono'
import { createEmailServiceFromTransport, type EmailService } from '@plughub_/email'
const service: EmailService = createEmailServiceFromTransport({ send: async () => ({ id: 'id' }) })
const app: Hono = createEmailApp(service)
void app
`,
  )
  console.log(
    '✓ C4 Hono + canonical consumer: route contract, app.route mount, no Node server or providers',
  )
}

function checkHonoWithProvider(resendDir) {
  const deps = {
    '@plughub_/email': requireTarball('@plughub_/email'),
    '@plughub_/email-hono': requireTarball('@plughub_/email-hono'),
    '@plughub_/provider-email-resend': requireTarball('@plughub_/provider-email-resend'),
  }
  const dir = createConsumer('c5-hono-provider', deps, {
    overrides: {
      '@plughub_/email': requireTarball('@plughub_/email'),
    },
  })
  assertAbsent(dir, ['@hono/node-server', '@plughub_/backkit'])
  runConsumerScript(
    dir,
    'smoke.mjs',
    `import assert from 'node:assert/strict'
import { createEmailApp } from '@plughub_/email-hono'
import { EmailError, isEmailError } from '@plughub_/email'
import { createEmailService, EmailError as ProviderEmailError } from '@plughub_/provider-email-resend'

assert.equal(ProviderEmailError, EmailError)
assert.throws(
  () => createEmailService({ apiKey: '' }),
  (error) => isEmailError(error) && error instanceof EmailError && error.code === 'configuration_error',
)

const service = createEmailService({ apiKey: 're_placeholder', maxRetries: 0 })
globalThis.fetch = async () =>
  new Response(JSON.stringify({ id: 'provider-c5' }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
const app = createEmailApp(service)
const response = await app.request('/emails', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ from: { address: 'a@example.com' }, to: [{ address: 'b@example.com' }], subject: 'Hi', text: 'Body' }),
})
assert.equal(response.status, 202)
assert.equal((await response.json()).id, 'provider-c5')
const status = await app.request('/emails/provider-c5')
assert.equal(status.status, 200)
assert.equal((await status.json()).status, 'sent')
console.log('C5 Hono + provider checks passed')
`,
  )
  compileConsumer(
    dir,
    `import { createEmailApp } from '@plughub_/email-hono'
import { createEmailService } from '@plughub_/provider-email-resend'
const app = createEmailApp(createEmailService({ apiKey: 're_placeholder' }))
void app
`,
  )
  void resendDir
  console.log(
    '✓ C5 Hono + provider consumer: provider service mounts in Hono app, identity preserved',
  )
}

function checkBackkitCliConsumer() {
  const deps = {
    '@plughub_/backkit': requireTarball('@plughub_/backkit'),
  }
  const dir = createConsumer('c6-cli', deps, {
    overrides: { '@plughub_/core': requireTarball('@plughub_/core') },
  })
  assertAbsent(dir, [
    '@plughub_/email',
    '@plughub_/email-hono',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
    'hono',
    '@hono/node-server',
  ])
  const cliBin = join(dir, 'node_modules', '@plughub_', 'backkit', 'dist', 'index.js')
  const cliPkg = installedPackage(dir, '@plughub_/backkit')
  const env = { ...process.env }
  delete env.BACKKIT_REGISTRY
  const versionResult = run(process.execPath, [cliBin, '--version'], { cwd: dir, env })
  assert.equal(versionResult.stdout.trim(), cliPkg.version)
  const listResult = run(process.execPath, [cliBin, 'list', '--json'], { cwd: dir, env })
  const capabilities = JSON.parse(listResult.stdout)
  assert.deepEqual(capabilities.map((item) => item.manifest.id).sort(), ['email', 'storage'])
  const emailCapability = capabilities.find((item) => item.manifest.id === 'email')
  assert.deepEqual(emailCapability.providers.map((provider) => provider.id).sort(), [
    'resend',
    'smtp',
  ])
  assert.equal(
    existsSync(
      join(
        dir,
        'node_modules',
        '@plughub_',
        'backkit',
        'dist',
        'registry',
        'email',
        'providers',
        'resend',
        'src',
      ),
    ),
    false,
  )
  assert.equal(
    existsSync(
      join(dir, 'node_modules', '@plughub_', 'backkit', 'dist', 'registry', 'email', 'shared'),
    ),
    false,
  )
  console.log(
    '✓ C6 packed CLI consumer: registry metadata available, Email runtime source excluded',
  )
}

function checkNegativeMetadataFixtures() {
  const resendEntry = packagesByName.get('@plughub_/provider-email-resend')
  const basePacked = JSON.parse(
    run('tar', ['-xOzf', tarballs['@plughub_/provider-email-resend'], 'package/package.json'])
      .stdout,
  )
  assert.throws(() => {
    const mutated = structuredClone(basePacked)
    delete mutated.dependencies['@plughub_/email']
    validatePackedManifestPolicy(resendEntry, mutated)
  }, /must declare @plughub_\/email dependency/)
  assert.throws(() => {
    const mutated = structuredClone(basePacked)
    mutated.dependencies['@plughub_/email'] = '^9.0.0'
    validatePackedManifestPolicy(resendEntry, mutated)
  }, /must resolve to \^0\.1\.0/)
  assert.throws(() => {
    const mutated = structuredClone(basePacked)
    mutated.dependencies['@plughub_/email'] = 'workspace:*'
    validatePackedManifestPolicy(resendEntry, mutated)
  }, /leaks workspace range/)
  const canonicalEntry = packagesByName.get('@plughub_/email')
  const baseCanonical = JSON.parse(
    run('tar', ['-xOzf', tarballs['@plughub_/email'], 'package/package.json']).stdout,
  )
  assert.throws(() => {
    const mutated = structuredClone(baseCanonical)
    mutated.dependencies.hono = '^5.0.3'
    validatePackedManifestPolicy(canonicalEntry, mutated)
  }, /runtime dependencies must be exactly zod/)

  // N2 runtime module-not-found when a provider's canonical dependency is missing.
  const resendConsumerCopy = join(workRoot, 'negative-n2-missing-canonical')
  cpSync(join(workRoot, 'consumer-c2-resend'), resendConsumerCopy, { recursive: true })
  deleteDirectory(join(resendConsumerCopy, 'node_modules', '@plughub_', 'email'))
  const missing = runExpectFailure(
    process.execPath,
    ['--input-type=module', '-e', "await import('@plughub_/provider-email-resend')"],
    { cwd: resendConsumerCopy },
  )
  assert.match(
    `${missing.stdout}\n${missing.stderr}`,
    /Cannot find package '@plughub_\/email'|ERR_MODULE_NOT_FOUND/,
  )
  console.log(
    '✓ N2/N3/N10 negative fixtures: missing dependency, incompatible range, workspace leak, no copy fallback',
  )
}

function checkLegacyUntouched() {
  const result = spawnSync('git', ['status', '--porcelain', '--', 'examples/basic-api'], {
    encoding: 'utf8',
    cwd: repoRoot,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`git status failed for legacy example: ${result.stderr}`)
  }
  assert.equal(
    result.stdout.trim(),
    '',
    'legacy examples/basic-api files (runtime/env) must not be modified',
  )
  console.log('✓ N12 legacy examples/basic-api remains untouched')
}

try {
  const metadataProblems = publicPackages.flatMap((entry) => validatePublicPackage(entry))
  if (metadataProblems.length > 0) {
    throw new Error(
      `Package metadata validation failed:\n${metadataProblems.map((problem) => `- ${problem}`).join('\n')}`,
    )
  }

  const tarballDir = join(workRoot, 'tarballs')
  mkdirSync(tarballDir, { recursive: true })

  for (const entry of publicPackages) {
    const tarball = packPackage(entry, tarballDir)
    validatePackedPackage(entry, tarball)
    tarballs[entry.pkg.name] = tarball
    entriesByPackage[entry.pkg.name] = entry
    console.log(`✓ packed and verified ${entry.pkg.name}@${entry.pkg.version}`)
  }

  checkCanonicalOnly()
  checkResendOnly()
  checkSmtpOnly()
  checkHonoOnly()
  checkHonoWithProvider(join(workRoot, 'consumer-c2-resend'))
  checkBackkitCliConsumer()
  checkNegativeMetadataFixtures()
  checkLegacyUntouched()

  console.log(
    `✓ package matrix complete: ${publicPackages.length} tarballs verified, isolated C1–C6 consumers and N1/N2/N3/N9/N10/N12 checks passed`,
  )
} finally {
  rmSync(workRoot, { recursive: true, force: true })
}
