import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []

function fail(message) {
  failures.push(message)
}

function read(relativePath) {
  const fullPath = join(repoRoot, relativePath)
  if (!existsSync(fullPath)) {
    fail(`${relativePath}: file is missing`)
    return ''
  }
  return readFileSync(fullPath, 'utf8')
}

function readJson(relativePath) {
  try {
    return JSON.parse(read(relativePath))
  } catch (error) {
    fail(
      `${relativePath}: invalid JSON (${error instanceof Error ? error.message : String(error)})`,
    )
    return {}
  }
}

function listFiles(relativeDir, extensions = ['.ts', '.tsx', '.js', '.mjs', '.json']) {
  const root = join(repoRoot, relativeDir)
  if (!existsSync(root)) return []
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (['node_modules', 'dist', '.turbo'].includes(entry.name)) continue
        walk(fullPath)
      } else if (entry.isFile()) {
        const rel = relative(repoRoot, fullPath).split(sep).join('/')
        if (extensions.length === 0 || extensions.some((ext) => rel.endsWith(ext))) files.push(rel)
      }
    }
  }
  walk(root)
  return files.sort()
}

function importsOf(source) {
  const specifiers = []
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1] && !specifiers.includes(match[1])) specifiers.push(match[1])
    }
  }
  return specifiers
}

function assertExportsShape(packagePath, expectedSubpaths) {
  const pkg = readJson(`${packagePath}/package.json`)
  const exportKeys = Object.keys(pkg.exports ?? {})
  for (const subpath of expectedSubpaths) {
    if (!exportKeys.includes(subpath)) fail(`${packagePath}: exports is missing "${subpath}"`)
  }
  const unexpected = exportKeys.filter((key) => !expectedSubpaths.includes(key))
  if (unexpected.length > 0) {
    fail(`${packagePath}: exports contains unexpected subpaths: ${unexpected.join(', ')}`)
  }
  for (const [subpath, value] of Object.entries(pkg.exports ?? {})) {
    if (subpath === './package.json') {
      if (value !== './package.json') {
        fail(`${packagePath}: exports["./package.json"] must be "./package.json"`)
      }
      continue
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      fail(`${packagePath}: exports["${subpath}"] must be a types/import condition object`)
      continue
    }
    const keys = Object.keys(value)
    if (keys[0] !== 'types' || keys[1] !== 'import' || keys.length !== 2) {
      fail(`${packagePath}: exports["${subpath}"] must declare types before import only`)
    }
    for (const target of Object.values(value)) {
      if (typeof target !== 'string' || !target.startsWith('./dist/') || target.includes('*')) {
        fail(`${packagePath}: exports["${subpath}"] target must be a concrete dist path`)
      }
    }
  }
  if (!Array.isArray(pkg.files) || !pkg.files.includes('README.md')) {
    fail(`${packagePath}: files must include README.md`)
  }
}

function assertNoForbiddenImports(files, forbidden, allowed) {
  for (const file of files) {
    const source = read(file)
    for (const specifier of importsOf(source)) {
      const normalized = specifier
        .split('/')
        .slice(0, specifier.startsWith('@') ? 2 : 1)
        .join('/')
      if (forbidden.some((prefix) => specifier === prefix || specifier.startsWith(`${prefix}/`))) {
        fail(`${file}: forbidden import "${specifier}"`)
      }
      if (allowed && !allowed(specifier)) {
        fail(`${file}: unexpected import "${specifier}" (${normalized})`)
      }
    }
  }
}

// Canonical @plughub_/email boundaries.
{
  const dir = 'packages/email'
  const pkg = readJson(`${dir}/package.json`)
  assertExportsShape(dir, ['.', './provider', './package.json'])
  assert.deepEqual(pkg.dependencies ?? {}, {
    ...pkg.dependencies,
    zod: pkg.dependencies?.zod,
  })
  if (Object.keys(pkg.dependencies ?? {}).join(',') !== 'zod') {
    fail(`${dir}: runtime dependencies must be exactly zod`)
  }
  for (const forbiddenDep of [
    'hono',
    '@hono/node-server',
    '@plughub_/core',
    '@plughub_/email-hono',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
    '@plughub_/backkit',
  ]) {
    if (pkg.dependencies?.[forbiddenDep] || pkg.devDependencies?.[forbiddenDep]) {
      fail(`${dir}: forbidden dependency "${forbiddenDep}"`)
    }
  }
  if (pkg.bin || pkg.sideEffects !== false) {
    fail(`${dir}: canonical runtime must be a side-effect-free library without bin entries`)
  }
  const files = listFiles(`${dir}/src`)
  assertNoForbiddenImports(
    files,
    [
      'hono',
      '@hono/node-server',
      '@plughub_/core',
      '@plughub_/backkit',
      '@plughub_/email-hono',
      '@plughub_/provider-email-resend',
      '@plughub_/provider-email-smtp',
      '@plughub_/email/dist',
      '@plughub_/email/provider',
    ],
    (specifier) =>
      specifier === 'zod' || specifier.startsWith('zod/') || specifier.startsWith('./'),
  )
  const index = read(`${dir}/src/index.ts`)
  const provider = read(`${dir}/src/provider.ts`)
  for (const required of [
    'EmailError',
    'isEmailError',
    'createEmailServiceFromTransport',
    'createInMemoryStore',
    'DEFAULT_STORE_MAX_ENTRIES',
    'DEFAULT_STORE_TTL_MS',
    'EmailAddressSchema',
    'SendEmailInputSchema',
    'SendEmailResultSchema',
    'EmailRecordSchema',
    'ErrorSchema',
  ]) {
    if (!index.includes(required)) fail(`${dir}/src/index.ts: missing public export "${required}"`)
  }
  for (const required of [
    'createAdapter',
    'formatAddress',
    'createRequestSignal',
    'runWithRetries',
    'trimmedRequiredString',
    'secretRequiredString',
    'boundedInteger',
    'DEFAULT_TIMEOUT_MS',
    'DEFAULT_RETRY_BASE_DELAY_MS',
    'MAX_RETRY_DELAY_MS',
  ]) {
    if (!provider.includes(required))
      fail(`${dir}/src/provider.ts: missing public export "${required}"`)
  }
  for (const internal of [
    'resolveEmailStore',
    'computeRetryDelay',
    'sleep',
    'toOutgoingMail',
    'normalizeSendOptions',
  ]) {
    if (index.includes(internal) || provider.includes(internal)) {
      fail(`${dir}: internal symbol "${internal}" must not be exported from public entry points`)
    }
  }
}

// Optional Hono adapter boundaries.
{
  const dir = 'packages/email-hono'
  const pkg = readJson(`${dir}/package.json`)
  assertExportsShape(dir, ['.', './package.json'])
  const deps = Object.keys(pkg.dependencies ?? {}).sort()
  if (deps.join(',') !== '@plughub_/email,hono') {
    fail(
      `${dir}: runtime dependencies must be only @plughub_/email and hono (received ${deps.join(', ')})`,
    )
  }
  if (pkg.dependencies?.['@plughub_/email'] !== 'workspace:^') {
    fail(`${dir}: @plughub_/email dependency must use workspace:^ during development`)
  }
  for (const forbiddenDep of ['@hono/node-server', '@plughub_/core', '@plughub_/backkit']) {
    if (pkg.dependencies?.[forbiddenDep] || pkg.devDependencies?.[forbiddenDep]) {
      fail(`${dir}: forbidden dependency "${forbiddenDep}"`)
    }
  }
  if (pkg.bin || pkg.sideEffects !== false) {
    fail(`${dir}: optional Hono adapter must not declare bin entries or side effects`)
  }
  const files = listFiles(`${dir}/src`)
  assertNoForbiddenImports(
    files,
    [
      '@hono/node-server',
      '@plughub_/core',
      '@plughub_/backkit',
      '@plughub_/provider-email-resend',
      '@plughub_/provider-email-smtp',
      '@plughub_/email/dist',
      'node:http',
      'node:https',
      'node:net',
    ],
    (specifier) =>
      specifier === '@plughub_/email' ||
      specifier === 'hono' ||
      specifier.startsWith('hono/') ||
      specifier.startsWith('./'),
  )
  const source = files.map((file) => read(file)).join('\n')
  if (!source.includes('export function createEmailApp')) {
    fail(`${dir}: must export createEmailApp(service)`)
  }
  if (/\bcreateServer\b/.test(source)) {
    fail(`${dir}: must not define or expose createServer`)
  }
  if (/\b(?:listen|serve)\s*\(/.test(source)) {
    fail(`${dir}: must not start a listening HTTP server`)
  }
}

// Provider package boundaries.
const providerExpectations = [
  {
    dir: 'registry/email/providers/resend',
    name: '@plughub_/provider-email-resend',
    allowedExternal: new Set(['@plughub_/email', 'zod']),
    forbiddenFiles: [
      'adapter.ts',
      'config-utils.ts',
      'errors.ts',
      'reliability.ts',
      'schemas.ts',
      'store.ts',
      'server.ts',
      'main.ts',
      'transport.ts',
    ],
  },
  {
    dir: 'registry/email/providers/smtp',
    name: '@plughub_/provider-email-smtp',
    allowedExternal: new Set(['@plughub_/email', 'zod', 'nodemailer']),
    forbiddenFiles: [
      'adapter.ts',
      'config-utils.ts',
      'errors.ts',
      'reliability.ts',
      'schemas.ts',
      'store.ts',
      'server.ts',
      'main.ts',
      'transport.ts',
      'http-retry.ts',
    ],
  },
]
for (const expectation of providerExpectations) {
  const { dir, name, allowedExternal, forbiddenFiles } = expectation
  const pkg = readJson(`${dir}/package.json`)
  if (pkg.name !== name) fail(`${dir}: package name must be ${name}`)
  assertExportsShape(dir, ['.', './package.json'])
  if (pkg.dependencies?.['@plughub_/email'] !== 'workspace:^') {
    fail(`${dir}: must depend on @plughub_/email using workspace:^`)
  }
  for (const [dep, version] of Object.entries(pkg.dependencies ?? {})) {
    if (dep === '@plughub_/email') continue
    if (String(version).startsWith('workspace:')) {
      fail(`${dir}: non-canonical dependency ${dep} must not use workspace protocol`)
    }
    if (!allowedExternal.has(dep)) {
      fail(`${dir}: unexpected runtime dependency "${dep}"`)
    }
  }
  for (const forbiddenDep of [
    'hono',
    '@hono/node-server',
    '@plughub_/core',
    '@plughub_/backkit',
    '@plughub_/email-hono',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
  ]) {
    if (pkg.dependencies?.[forbiddenDep] || pkg.devDependencies?.[forbiddenDep]) {
      fail(`${dir}: forbidden dependency "${forbiddenDep}"`)
    }
  }
  if (pkg.scripts?.dev || pkg.scripts?.start) {
    fail(`${dir}: provider must not expose dev or start scripts`)
  }
  if (pkg.bin || pkg.sideEffects !== false) {
    fail(`${dir}: provider must be a side-effect-free library without bin entries`)
  }
  for (const file of forbiddenFiles) {
    if (existsSync(join(repoRoot, dir, 'src', file))) {
      fail(`${dir}/src/${file}: copied/legacy runtime or HTTP entry file must be removed`)
    }
  }
  const files = listFiles(`${dir}/src`, ['.ts']).filter((file) => !file.endsWith('.test.ts'))
  for (const file of files) {
    const source = read(file)
    for (const specifier of importsOf(source)) {
      if (specifier.startsWith('.') || specifier.startsWith('node:')) continue
      if (specifier === '@plughub_/email' || specifier === '@plughub_/email/provider') continue
      const packageName = specifier.startsWith('@')
        ? specifier.split('/').slice(0, 2).join('/')
        : specifier.split('/')[0]
      if (allowedExternal.has(packageName) && packageName !== '@plughub_/email') continue
      fail(`${file}: only public package entry points are allowed; received "${specifier}"`)
    }
    if (/\bcreateServer\b/.test(source)) {
      fail(`${file}: provider must not define or export createServer`)
    }
    if (/\bfrom\s+['"](?:hono|@hono\/node-server)['"]/.test(source)) {
      fail(`${file}: provider must not import Hono or @hono/node-server`)
    }
  }
  const entrySource = files
    .filter((file) => /\/src\/(?:index|lib)\.ts$/.test(file))
    .map(read)
    .join('\n')
  if (/\b(?:isRetryableHttpStatus|parseRetryAfter)\b/.test(entrySource)) {
    fail(`${dir}: HTTP retry helpers must remain private and unexported`)
  }
  if (/export\s+(?:type\s+)?\{[^}]*\bcreateServer\b/.test(entrySource)) {
    fail(`${dir}: createServer export must be removed`)
  }
}

// Registry cleanup and manifest metadata presence.
if (existsSync(join(repoRoot, 'registry/email/shared'))) {
  fail('registry/email/shared: copied shared runtime directory must be removed')
}
if (existsSync(join(repoRoot, 'scripts/sync-email-runtime.mjs'))) {
  fail('scripts/sync-email-runtime.mjs: runtime sync script must be removed')
}
{
  const rootPkg = readJson('package.json')
  if (rootPkg.scripts?.['check:email-runtime']) {
    fail('package.json: check:email-runtime must be removed')
  }
  if (!rootPkg.scripts?.['check:canonical-email-boundaries']) {
    fail('package.json: check:canonical-email-boundaries script is required')
  }
  const ci = read('.github/workflows/ci.yml')
  if (/sync-email-runtime|check:email-runtime|shared email runtime/i.test(ci)) {
    fail('.github/workflows/ci.yml: stale shared runtime sync check remains')
  }
  if (!ci.includes('check:canonical-email-boundaries')) {
    fail('.github/workflows/ci.yml: must run check:canonical-email-boundaries')
  }
}
{
  const capability = read('registry/email/capability.yaml')
  for (const needle of [
    'packages:',
    'canonical:',
    'name: "@plughub_/email"',
    'range: "^0.1.0"',
    'integrations:',
    'id: hono',
    'mode: http',
    'name: "@plughub_/email-hono"',
    'range: "^0.1.0"',
  ]) {
    if (!capability.includes(needle)) {
      fail(`registry/email/capability.yaml: missing package metadata "${needle}"`)
    }
  }
  for (const [provider, pkgName, range] of [
    ['resend', '@plughub_/provider-email-resend', '^0.2.0'],
    ['smtp', '@plughub_/provider-email-smtp', '^0.3.0'],
  ]) {
    const manifest = read(`registry/email/providers/${provider}/provider.yaml`)
    for (const needle of [
      'packages:',
      `name: "${pkgName}"`,
      `range: "${range}"`,
      'name: "@plughub_/email"',
      'range: "^0.1.0"',
      'type: none',
    ]) {
      if (!manifest.includes(needle)) {
        fail(`registry/email/providers/${provider}/provider.yaml: missing "${needle}"`)
      }
    }
    if (/contractTest:/.test(manifest)) {
      fail(`registry/email/providers/${provider}/provider.yaml: stale contractTest pointer remains`)
    }
  }
}

// CLI must not declare Email runtime dependencies or copy provider runtime definitions.
{
  const pkg = readJson('apps/cli/package.json')
  for (const forbiddenDep of [
    '@plughub_/email',
    '@plughub_/email-hono',
    '@plughub_/provider-email-resend',
    '@plughub_/provider-email-smtp',
    'hono',
    '@hono/node-server',
  ]) {
    if (pkg.dependencies?.[forbiddenDep] || pkg.devDependencies?.[forbiddenDep]) {
      fail(`apps/cli: CLI must not depend on "${forbiddenDep}"`)
    }
  }
  const cliSourceFiles = listFiles('apps/cli/src', ['.ts']).filter(
    (file) => !file.endsWith('.test.ts'),
  )
  const forbiddenDefinitions = [
    /\bclass\s+EmailError\b/,
    /\bclass\s+InMemoryEmailStore\b/,
    /\bconst\s+SendEmailInputSchema\b/,
    /\bfunction\s+createEmailServiceFromTransport\b/,
    /\bfunction\s+runWithRetries\b/,
    /\bfunction\s+createRequestSignal\b/,
    /\bfunction\s+createAdapter\b/,
  ]
  for (const file of cliSourceFiles) {
    const source = read(file)
    for (const pattern of forbiddenDefinitions) {
      if (pattern.test(source)) {
        fail(`${file}: copied Email runtime implementation detected (${pattern})`)
      }
    }
  }
  for (const legacyDir of ['apps/cli/src/templates/email', 'apps/cli/registry/email/shared']) {
    if (existsSync(join(repoRoot, legacyDir))) {
      fail(`${legacyDir}: copied Email source directory must not exist in CLI`)
    }
  }
}

if (failures.length > 0) {
  console.error(
    `Canonical Email boundary check failed:\n${failures.map((failure) => `- ${failure}`).join('\n')}`,
  )
  process.exit(1)
}
console.log('✓ Canonical Email boundaries and package metadata are clean.')
