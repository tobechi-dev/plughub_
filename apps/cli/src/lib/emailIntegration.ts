import type { CapabilityManifest, Integration, PackageRef, ProviderManifest } from '@plughub_/core'
import { readCliVersion } from './version.js'

export type EmailScaffoldMode = 'in-process' | 'http'

export interface EmailScaffoldPlan {
  mode: EmailScaffoldMode
  capability: CapabilityManifest
  provider: ProviderManifest
  canonical: PackageRef
  providerPackage: PackageRef
  integration?: PackageRef
  hostDependencies: PackageRef[]
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  packages: {
    canonical: PackageRef
    provider: PackageRef
    integration?: PackageRef
    hostDependencies: PackageRef[]
  }
  files: Record<string, { content: string; mode?: number }>
  envExample: string
  generatedFiles: string[]
  dependencyList: string[]
}

const PLUGHUB_PACKAGE_NAME = /^@plughub_\/[a-z0-9][a-z0-9-]*$/
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const SIMPLE_RANGE = /^(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const INTEGRATION_ID = /^[a-z][a-z0-9-]*$/

export class EmailMetadataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailMetadataError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validatePackageRef(
  value: unknown,
  label: string,
  options: { plughub: boolean; allowRange?: boolean },
): PackageRef {
  if (!isRecord(value)) {
    throw new EmailMetadataError(`${label} must be an object with name and range.`)
  }
  const { name, range } = value
  const namePattern = options.plughub ? PLUGHUB_PACKAGE_NAME : PACKAGE_NAME
  if (typeof name !== 'string' || !namePattern.test(name)) {
    throw new EmailMetadataError(
      `${label}.name must be a valid ${options.plughub ? '@plughub_/' : ''}package name.`,
    )
  }
  if (typeof range !== 'string' || range.trim() === '') {
    throw new EmailMetadataError(`${label}.range must be a non-empty compatible range.`)
  }
  if (range.startsWith('workspace:') || !SIMPLE_RANGE.test(range.trim())) {
    throw new EmailMetadataError(
      `${label}.range "${range}" must be an explicit compatible semver range, not a workspace protocol range.`,
    )
  }
  if (options.allowRange === false && range.trim() !== range) {
    throw new EmailMetadataError(`${label}.range must not contain surrounding whitespace.`)
  }
  return { name, range: range.trim() }
}

function validateIntegration(value: unknown, label: string): Integration {
  if (!isRecord(value)) throw new EmailMetadataError(`${label} must be an object.`)
  if (typeof value.id !== 'string' || !INTEGRATION_ID.test(value.id)) {
    throw new EmailMetadataError(`${label}.id must be a lowercase integration identifier.`)
  }
  if (value.mode !== 'http') {
    throw new EmailMetadataError(`${label}.mode must be "http".`)
  }
  const packageRef = validatePackageRef(value.package, `${label}.package`, { plughub: true })
  if (value.optional !== undefined && typeof value.optional !== 'boolean') {
    throw new EmailMetadataError(`${label}.optional must be a boolean when present.`)
  }
  const hostDependencies: PackageRef[] = []
  if (value.hostDependencies !== undefined) {
    if (!Array.isArray(value.hostDependencies)) {
      throw new EmailMetadataError(`${label}.hostDependencies must be an array.`)
    }
    const seen = new Set<string>()
    value.hostDependencies.forEach((dependency, index) => {
      const ref = validatePackageRef(dependency, `${label}.hostDependencies[${index}]`, {
        plughub: false,
      })
      if (seen.has(ref.name)) {
        throw new EmailMetadataError(
          `${label}.hostDependencies contains duplicate package "${ref.name}".`,
        )
      }
      seen.add(ref.name)
      hostDependencies.push(ref)
    })
  }
  return {
    id: value.id,
    mode: 'http',
    package: packageRef,
    optional: value.optional ?? true,
    hostDependencies,
  }
}

export interface ResolvedEmailMetadata {
  mode: EmailScaffoldMode
  canonical: PackageRef
  providerPackage: PackageRef
  integration?: PackageRef
  hostDependencies: PackageRef[]
}

function validateEmailScaffoldMode(mode: unknown): EmailScaffoldMode {
  if (mode !== 'in-process' && mode !== 'http') {
    throw new EmailMetadataError(
      `Unsupported email scaffold mode "${String(mode)}"; expected "in-process" or "http".`,
    )
  }
  return mode
}

export function resolveEmailMetadata(
  capability: CapabilityManifest,
  provider: ProviderManifest,
  mode: EmailScaffoldMode,
): ResolvedEmailMetadata {
  const resolvedMode = validateEmailScaffoldMode(mode)
  if (capability.id !== 'email') {
    throw new EmailMetadataError(
      `package-based Email generation requires the email capability, received "${capability.id}".`,
    )
  }
  if (provider.capability !== 'email') {
    throw new EmailMetadataError(
      `provider "${provider.id}" is not an email provider (capability "${provider.capability}").`,
    )
  }
  const capabilityPackages = capability.packages
  if (!capabilityPackages) {
    throw new EmailMetadataError(
      'email capability metadata is missing "packages". Update the registry capability manifest; Backkit does not copy provider source as a fallback.',
    )
  }
  const canonical = validatePackageRef(
    capabilityPackages.canonical,
    'capability.packages.canonical',
    { plughub: true },
  )

  const integrationsRaw = (capabilityPackages as { integrations?: unknown }).integrations ?? []
  if (!Array.isArray(integrationsRaw)) {
    throw new EmailMetadataError('capability.packages.integrations must be an array.')
  }
  const integrations: Integration[] = []
  const seenIds = new Set<string>()
  integrationsRaw.forEach((integration, index) => {
    const validated = validateIntegration(integration, `capability.packages.integrations[${index}]`)
    if (seenIds.has(validated.id)) {
      throw new EmailMetadataError(
        `duplicate integration id "${validated.id}" in capability metadata.`,
      )
    }
    seenIds.add(validated.id)
    integrations.push(validated)
  })

  const providerPackages = provider.packages
  if (!providerPackages) {
    throw new EmailMetadataError(
      `provider "${provider.id}" metadata is missing "packages". Update the provider manifest; Backkit does not copy provider source as a fallback.`,
    )
  }
  const providerPackage = validatePackageRef(
    providerPackages.provider,
    'provider.packages.provider',
    { plughub: true },
  )
  const providerCanonical = validatePackageRef(
    providerPackages.canonical,
    'provider.packages.canonical',
    { plughub: true },
  )
  if (providerCanonical.name !== canonical.name) {
    throw new EmailMetadataError(
      `provider canonical package "${providerCanonical.name}" does not match capability canonical package "${canonical.name}".`,
    )
  }
  if (providerCanonical.range !== canonical.range) {
    throw new EmailMetadataError(
      `provider canonical range "${providerCanonical.range}" does not match capability canonical range "${canonical.range}".`,
    )
  }
  if (providerPackage.name === canonical.name) {
    throw new EmailMetadataError('provider package must be distinct from the canonical package.')
  }

  let integration: Integration | undefined
  if (resolvedMode === 'http') {
    integration = integrations.find((candidate) => candidate.id === 'hono')
    integration ??= integrations.find((candidate) => candidate.mode === 'http')
    if (!integration) {
      throw new EmailMetadataError(
        'HTTP generation requires an "http" integration entry in capability package metadata (for example id "hono").',
      )
    }
    const requiredHostDeps = ['hono', '@hono/node-server']
    for (const required of requiredHostDeps) {
      if (!integration.hostDependencies.some((dependency) => dependency.name === required)) {
        throw new EmailMetadataError(
          `HTTP integration "${integration.id}" metadata must declare host dependency "${required}".`,
        )
      }
    }
    if (integration.package.name === canonical.name) {
      throw new EmailMetadataError(
        'integration package must be distinct from the canonical package.',
      )
    }
  }

  return {
    mode: resolvedMode,
    canonical,
    providerPackage,
    integration: integration?.package,
    hostDependencies: integration?.hostDependencies ?? [],
  }
}

export function emailDependencyList(
  capability: CapabilityManifest,
  provider: ProviderManifest,
  mode: EmailScaffoldMode,
): string[] {
  const resolved = resolveEmailMetadata(capability, provider, mode)
  return dependencyMap(resolved).map(([name, range]) => `${name}@${range}`)
}

function dependencyMap(resolved: ResolvedEmailMetadata): [string, string][] {
  const entries: [string, string][] = [
    [resolved.canonical.name, resolved.canonical.range],
    [resolved.providerPackage.name, resolved.providerPackage.range],
  ]
  if (resolved.mode === 'http' && resolved.integration) {
    entries.push([resolved.integration.name, resolved.integration.range])
    for (const dependency of resolved.hostDependencies) {
      entries.push([dependency.name, dependency.range])
    }
  }
  const seen = new Set<string>()
  for (const [name] of entries) {
    if (seen.has(name)) {
      throw new EmailMetadataError(`duplicate generated dependency "${name}" in package metadata.`)
    }
    seen.add(name)
  }
  return entries
}

function fieldDescription(description: string): string {
  return description.replace(/\s+/g, ' ').replaceAll('|', '\\|').trim()
}

function generateEnvExample(provider: ProviderManifest, mode: EmailScaffoldMode): string {
  const lines: string[] = []
  if (mode === 'in-process') {
    lines.push('# Placeholder configuration generated by Backkit from the provider manifest.')
    lines.push('# Replace placeholders with your own values; never commit real credentials.')
    lines.push('')
  } else {
    lines.push('# Placeholder configuration generated by Backkit from the provider manifest.')
    lines.push('# Replace placeholders with your own values; never commit real credentials.')
    lines.push('')
    lines.push('# SEC-02 warning: this HTTP scaffold is not production-hardened.')
    lines.push(
      '# It provides no authentication, authorization, sender/tenant policy, rate limiting, or TLS.',
    )
    lines.push(
      '# Do not expose it publicly without separate application or reverse-proxy controls.',
    )
    lines.push('')
  }

  for (const [key, field] of Object.entries(provider.config ?? {})) {
    for (const line of field.description.split(/\r?\n/)) {
      lines.push(`# ${line}`)
    }
    if (field.required === false && field.default === undefined) {
      lines.push(`# ${key} is optional and has no default; set it if needed.`)
      lines.push('')
      continue
    }
    let value: string
    if (field.default !== undefined) {
      value = String(field.default)
    } else if (field.type === 'boolean') {
      value = 'false'
    } else if (field.type === 'number') {
      value = '0'
    } else {
      value = 'replace-me'
    }
    lines.push(`${key}=${value}`)
    lines.push('')
  }

  if (mode === 'http') {
    lines.push('# App-owned HTTP bootstrap settings (explicit --http opt-in).')
    lines.push('# Defaults below bind to loopback 127.0.0.1 only and cap request body size.')
    lines.push(
      '# Setting HOST to a non-loopback address prints a prominent warning and is not supported by default.',
    )
    lines.push('HOST=127.0.0.1')
    lines.push('PORT=8787')
    lines.push('MAX_BODY_BYTES=1048576')
    lines.push('REQUEST_TIMEOUT_MS=30000')
    lines.push('MAX_CONCURRENT_REQUESTS=10')
    lines.push('SHUTDOWN_TIMEOUT_MS=10000')
    lines.push('')
    lines.push('# Baseline guardrails (1 MiB body limit -> 413, 30s request timeout -> 504,')
    lines.push(
      '# 10 concurrent requests -> 503, 10s shutdown drain) are not full security hardening.',
    )
    lines.push('# SEC-02 remains open: no authentication, authorization, sender/tenant policy,')
    lines.push(
      '# rate limiting, or TLS. Add authentication and rate limiting at the app/reverse-proxy layer.',
    )
  }

  return `${lines.join('\n').trimEnd()}\n`
}

function configTable(provider: ProviderManifest): string {
  const rows = Object.entries(provider.config ?? {}).map(([key, field]) => {
    const flags: string[] = [field.type]
    if (field.required === false) flags.push('optional')
    if (field.type === 'string' && field.secret) flags.push('secret')
    const fallback =
      field.default === undefined ? '—' : `\`${String(field.default).replaceAll('|', '\\|')}\``
    return `| \`${key}\` | ${flags.join(', ')} | ${fieldDescription(field.description)} | ${fallback} |`
  })
  if (rows.length === 0) return ''
  return ['| Variable | Type | Description | Default |', '| --- | --- | --- | --- |', ...rows].join(
    '\n',
  )
}

function smokeValidEnvLiteral(provider: ProviderManifest): string {
  const env: Record<string, string> = {}
  for (const [key, field] of Object.entries(provider.config ?? {})) {
    if (field.required === false) continue
    if (field.type !== 'string') continue
    const upper = key.toUpperCase()
    if (upper.includes('API_KEY')) env[key] = 're_placeholder'
    else if (upper.includes('HOST')) env[key] = 'localhost'
    else if (upper.includes('USER')) env[key] = 'test-user'
    else if (upper.includes('PASSWORD') || upper.includes('SECRET') || upper.includes('TOKEN'))
      env[key] = 'test-password'
    else env[key] = 'test-value'
  }
  return JSON.stringify(env, null, 2)
}

function generateReadme(
  provider: ProviderManifest,
  resolved: ResolvedEmailMetadata,
  capability: CapabilityManifest,
): string {
  const lines: string[] = []
  lines.push('# Email Backend')
  lines.push('')
  lines.push(
    `This private project was generated by Backkit as thin package glue for the Plughub email capability using the ${provider.name} provider. It contains no copied capability runtime source.`,
  )
  lines.push('')
  lines.push('## Packages')
  lines.push('')
  lines.push(`- \`${resolved.canonical.name}\` \`${resolved.canonical.range}\` — canonical runtime`)
  lines.push(
    `- \`${resolved.providerPackage.name}\` \`${resolved.providerPackage.range}\` — ${provider.name} provider`,
  )
  if (resolved.mode === 'http' && resolved.integration) {
    lines.push(
      `- \`${resolved.integration.name}\` \`${resolved.integration.range}\` — optional Hono HTTP adapter`,
    )
    for (const hostDependency of resolved.hostDependencies) {
      lines.push(`- \`${hostDependency.name}\` \`${hostDependency.range}\` — HTTP host dependency`)
    }
  }
  lines.push('')
  lines.push('## Configuration')
  lines.push('')
  const table = configTable(provider)
  if (table) {
    lines.push(table)
    lines.push('')
  }
  lines.push(
    '`loadConfig()` validates `process.env`; the packages do not automatically load `.env` files. Use your runtime or package manager to load `.env` (for example `node --env-file=.env ...`). `.env` was generated from `.env.example` with placeholder-only values and mode `0600`.',
  )
  lines.push('')
  if (resolved.mode === 'in-process') {
    lines.push('## In-process usage (default)')
    lines.push('')
    lines.push(
      'This generated project is an in-process service only. It does not include an HTTP server, Hono dependencies, `dev` or `start` scripts, or `createServer`.',
    )
    lines.push('')
    lines.push('```ts')
    lines.push("import { createEmailServiceFromEnv } from './src/email.js'")
    lines.push('')
    lines.push('const email = createEmailServiceFromEnv()')
    lines.push('```')
    lines.push('')
    lines.push(
      'Set values in `.env` and pass it to your runtime, or call `createEmailServiceFromEnv(env)` with your own environment object. The canonical `EmailService` exposes `sendEmail` and `getEmailStatus`; status records use the bounded process-local in-memory store unless you inject a store.',
    )
    lines.push('')
  } else {
    lines.push('## HTTP usage (explicit `--http` opt-in)')
    lines.push('')
    lines.push(
      'This project explicitly opted into an app-owned Hono HTTP bootstrap using `@plughub_/email-hono`. It does not copy provider runtime code and does not export `createServer`.',
    )
    lines.push('')
    lines.push('```ts')
    lines.push("import { createApp } from './src/app.js'")
    lines.push('')
    lines.push('const app = createApp()')
    lines.push('```')
    lines.push('')
    lines.push(
      'Run the included server with your package manager’s `dev` script, or build and run:',
    )
    lines.push('')
    lines.push('```sh')
    lines.push('node --env-file=.env dist/main.js')
    lines.push('```')
    lines.push('')
    lines.push(
      'The server defaults to `http://127.0.0.1:8787` and binds to loopback `127.0.0.1` unless `HOST` is explicitly set.',
    )
    lines.push('')
    lines.push('| Variable | Default | Purpose |')
    lines.push('| --- | --- | --- |')
    lines.push(
      '| `HOST` | `127.0.0.1` | Bind address; non-loopback values print a prominent warning |',
    )
    lines.push('| `PORT` | `8787` | Listen port |')
    lines.push(
      '| `MAX_BODY_BYTES` | `1048576` (1 MiB) | Request body cap; larger bodies get `413` before JSON parsing/logging |',
    )
    lines.push(
      '| `REQUEST_TIMEOUT_MS` | `30000` (30s) | Per-request handling timeout; returns `504` |',
    )
    lines.push(
      '| `MAX_CONCURRENT_REQUESTS` | `10` | Bounded in-flight requests; excess requests get `503` |',
    )
    lines.push(
      '| `SHUTDOWN_TIMEOUT_MS` | `10000` (10s) | Graceful SIGINT/SIGTERM shutdown drain bound |',
    )
    lines.push('')
    lines.push('### Security warning (SEC-02 remains open)')
    lines.push('')
    lines.push(
      'These baseline guardrails are not full security hardening. The generated HTTP server provides **no authentication, no authorization, no sender/tenant policy, no rate limiting, and no TLS**. It defaults to loopback only; do not expose it publicly without separate application or reverse-proxy controls. SEC-02 remains open and unresolved.',
    )
    lines.push('')
  }
  lines.push('## Notes')
  lines.push('')
  lines.push(
    `- Capability manifest version: \`${capability.version}\`; provider manifest version: \`${provider.version}\`.`,
  )
  lines.push(
    '- Generated package metadata, ranges, mode, and owned files are recorded in `backkit.json`.',
  )
  lines.push(
    '- Existing legacy copied-source projects are documented in `docs/email-packages-migration.md` in the Plughub repository.',
  )
  lines.push(
    '- Optional HTTP scaffolds require explicit opt-in; `backkit add email` defaults to in-process.',
  )
  lines.push('')
  return lines.join('\n')
}

function generateSrcEmail(provider: ProviderManifest, resolved: ResolvedEmailMetadata): string {
  return `import {
  createEmailService,
  loadConfig,
  type EmailService,
} from '${resolved.providerPackage.name}'

/**
 * Create an in-process ${provider.name} email service from environment configuration.
 * This is thin generated glue around the public provider and canonical packages.
 */
export function createEmailServiceFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): EmailService {
  return createEmailService(loadConfig(env))
}

export { createEmailService, loadConfig }
export type { EmailService }
`
}

function generateSrcApp(provider: ProviderManifest): string {
  return `import { AsyncLocalStorage } from 'node:async_hooks'
import type { EmailService } from '@plughub_/email'
import { createEmailApp } from '@plughub_/email-hono'
import { Hono } from 'hono'
import { createEmailServiceFromEnv } from './email.js'

export interface EmailHttpLimits {
  maxBodyBytes: number
  requestTimeoutMs: number
  maxConcurrentRequests: number
}

export const DEFAULT_EMAIL_HTTP_LIMITS: EmailHttpLimits = {
  maxBodyBytes: 1024 * 1024,
  requestTimeoutMs: 30_000,
  maxConcurrentRequests: 10,
}

function jsonError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

class RequestBodyTooLargeError extends Error {
  constructor() {
    super('Request body exceeds the configured limit')
    this.name = 'RequestBodyTooLargeError'
  }
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new Error('Request aborted')
}

async function readBoundedBody(
  request: Request,
  maxBodyBytes: number,
  signal: AbortSignal,
): Promise<Uint8Array | null> {
  const contentLength = request.headers.get('content-length')
  if (contentLength !== null) {
    const trimmed = contentLength.trim()
    if (/^\\d+$/.test(trimmed) && Number(trimmed) > maxBodyBytes) {
      void request.body?.cancel().catch(() => undefined)
      throw new RequestBodyTooLargeError()
    }
  }

  const body = request.body
  if (!body) return null

  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  let cancelRequested = false
  const cancelReader = (): void => {
    if (cancelRequested) return
    cancelRequested = true
    void reader.cancel().catch(() => undefined)
  }
  const onAbort = (): void => {
    cancelReader()
  }
  if (signal.aborted) {
    cancelReader()
  } else {
    signal.addEventListener('abort', onAbort, { once: true })
  }

  try {
    for (;;) {
      if (signal.aborted) throw abortError(signal)
      const { done, value } = await reader.read()
      if (signal.aborted) throw abortError(signal)
      if (done) break
      if (!value || value.byteLength === 0) continue
      if (total + value.byteLength > maxBodyBytes) {
        cancelReader()
        throw new RequestBodyTooLargeError()
      }
      chunks.push(value)
      total += value.byteLength
    }
  } finally {
    signal.removeEventListener('abort', onAbort)
    try {
      reader.releaseLock()
    } catch {
      // The reader may already be released after cancellation.
    }
  }

  const bodyBytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bodyBytes
}

/**
 * Generated app-owned ${provider.name} HTTP wiring with baseline DoS guardrails.
 * Not production-hardened: no authentication, authorization, sender/tenant policy,
 * rate limiting, or TLS. SEC-02 remains open.
 */
export function createApp(
  service: EmailService = createEmailServiceFromEnv(),
  limits: Partial<EmailHttpLimits> = {},
): Hono {
  const resolved = { ...DEFAULT_EMAIL_HTTP_LIMITS, ...limits }
  if (!Number.isInteger(resolved.maxBodyBytes) || resolved.maxBodyBytes < 1) {
    throw new Error('maxBodyBytes must be a positive integer')
  }
  if (!Number.isInteger(resolved.requestTimeoutMs) || resolved.requestTimeoutMs < 1) {
    throw new Error('requestTimeoutMs must be a positive integer')
  }
  if (!Number.isInteger(resolved.maxConcurrentRequests) || resolved.maxConcurrentRequests < 1) {
    throw new Error('maxConcurrentRequests must be a positive integer')
  }

  const app = new Hono()
  const requestSignals = new AsyncLocalStorage<AbortSignal>()
  let inFlight = 0

  app.use('*', async (c, next) => {
    if (inFlight >= resolved.maxConcurrentRequests) {
      void c.req.raw.body?.cancel().catch(() => undefined)
      return jsonError(503, 'server_busy', 'Too many concurrent requests')
    }
    inFlight += 1

    const controller = new AbortController()
    const incomingSignal = c.req.raw.signal
    let released = false
    const releaseSlot = (): void => {
      if (released) return
      released = true
      inFlight -= 1
    }
    const onIncomingAbort = (): void => {
      if (!controller.signal.aborted) {
        controller.abort(incomingSignal.reason ?? new Error('Request aborted'))
      }
    }
    if (incomingSignal.aborted) onIncomingAbort()
    else incomingSignal.addEventListener('abort', onIncomingAbort, { once: true })
    const detachIncomingAbort = (): void => {
      incomingSignal.removeEventListener('abort', onIncomingAbort)
    }

    let timedOut = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<Response>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true
        const timeoutResponse = jsonError(
          504,
          'request_timeout',
          'Request exceeded the configured timeout',
        )
        // Hono ignores a middleware response after next() once the downstream
        // route has finalized the context. Claim the context before aborting
        // provider work so an abort-reactive service cannot finalize a late
        // 408/500/202 response ahead of the timeout outcome.
        c.res = timeoutResponse
        resolve(timeoutResponse)
        if (!controller.signal.aborted) {
          controller.abort(new Error('Request timed out'))
        }
      }, resolved.requestTimeoutMs)
    })

    const work = requestSignals.run(controller.signal, async (): Promise<Response> => {
      try {
        const request = c.req.raw
        const bodyBytes = await readBoundedBody(request, resolved.maxBodyBytes, controller.signal)
        if (bodyBytes !== null) {
          const headers = new Headers(request.headers)
          headers.delete('transfer-encoding')
          headers.set('content-length', String(bodyBytes.byteLength))
          c.req.raw = new Request(request.url, {
            method: request.method,
            headers,
            body: bodyBytes.byteLength > 0 ? bodyBytes : undefined,
            signal: controller.signal,
          })
        }
      } catch (error) {
        if (error instanceof RequestBodyTooLargeError) {
          return jsonError(413, 'payload_too_large', 'Request body exceeds the configured limit')
        }
        if (controller.signal.aborted) {
          if (timedOut) {
            return jsonError(504, 'request_timeout', 'Request exceeded the configured timeout')
          }
          return jsonError(408, 'aborted', 'Request was aborted')
        }
        return jsonError(400, 'invalid_body', 'Request body could not be read')
      }
      if (controller.signal.aborted) {
        if (timedOut) {
          return jsonError(504, 'request_timeout', 'Request exceeded the configured timeout')
        }
        return jsonError(408, 'aborted', 'Request was aborted')
      }
      await next()
      return c.res
    })

    const settled = work.then(
      (response) => {
        releaseSlot()
        detachIncomingAbort()
        return response
      },
      (error: unknown) => {
        releaseSlot()
        detachIncomingAbort()
        throw error
      },
    )
    void settled.catch(() => undefined)

    try {
      return await Promise.race([settled, timeout])
    } finally {
      if (timer !== undefined) clearTimeout(timer)
      detachIncomingAbort()
    }
  })

  const serviceWithSignal: EmailService = {
    sendEmail(input, options) {
      if (options !== undefined) return service.sendEmail(input, options)
      const signal = requestSignals.getStore()
      return signal ? service.sendEmail(input, { signal }) : service.sendEmail(input)
    },
    getEmailStatus(id) {
      return service.getEmailStatus(id)
    },
  }

  app.route('/', createEmailApp(serviceWithSignal))
  return app
}
`
}

function generateSrcMain(provider: ProviderManifest): string {
  return `import { serve } from '@hono/node-server'
import { createApp } from './app.js'

function parseIntegerEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  if (!/^\\d+$/.test(raw.trim())) {
    throw new Error(\`\${name} must be an integer between \${min} and \${max}\`)
  }
  const value = Number(raw)
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(\`\${name} must be an integer between \${min} and \${max}\`)
  }
  return value
}

function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === '::1' || host === '[::1]' || host === 'localhost'
}

const host = process.env.HOST?.trim() || '127.0.0.1'
const port = parseIntegerEnv('PORT', 8787, 1, 65535)
const maxBodyBytes = parseIntegerEnv('MAX_BODY_BYTES', 1024 * 1024, 1, 10 * 1024 * 1024)
const requestTimeoutMs = parseIntegerEnv('REQUEST_TIMEOUT_MS', 30_000, 1, 3_600_000)
const maxConcurrentRequests = parseIntegerEnv('MAX_CONCURRENT_REQUESTS', 10, 1, 10_000)
const shutdownTimeoutMs = parseIntegerEnv('SHUTDOWN_TIMEOUT_MS', 10_000, 1, 600_000)

console.warn(
  'Email HTTP scaffold warning: no authentication, authorization, sender/tenant policy, rate limiting, or TLS. Baseline body/timeout/concurrency/shutdown guardrails only; SEC-02 remains open and is not resolved. Do not expose publicly without separate application or reverse-proxy controls.',
)
if (!isLoopbackHost(host)) {
  console.warn(
    \`WARNING: HOST="\${host}" is not a loopback address. This scaffold has no authentication, authorization, rate limiting, or TLS; do not expose it publicly without separate controls. SEC-02 remains open.\`,
  )
}
if (maxBodyBytes > 1024 * 1024) {
  console.warn(
    \`Warning: MAX_BODY_BYTES is larger than the 1 MiB default (\${maxBodyBytes} bytes).\`,
  )
}

const app = createApp(undefined, {
  maxBodyBytes,
  requestTimeoutMs,
  maxConcurrentRequests,
})

const server = serve({ fetch: app.fetch, hostname: host, port }, (info) => {
  const displayHost = host.includes(':') && !host.startsWith('[') ? \`[\${host}]\` : host
  console.log(\`Email HTTP server listening on http://\${displayHost}:\${info.port}\`)
})

let shuttingDown = false
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return
  shuttingDown = true
  console.log(\`Received \${signal}; shutting down gracefully (timeout \${shutdownTimeoutMs}ms)...\`)
  const forceTimer = setTimeout(() => {
    console.error('Graceful shutdown timed out; forcing exit.')
    process.exit(1)
  }, shutdownTimeoutMs)

  try {
    server.close((error?: Error) => {
      clearTimeout(forceTimer)
      if (error) {
        console.error('Error while closing HTTP server:', error.message)
        process.exit(1)
      }
      process.exit(0)
    })
    if ('closeIdleConnections' in server && typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections()
    }
  } catch (error) {
    clearTimeout(forceTimer)
    console.error('Failed to close HTTP server:', error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
// Generated for the ${provider.name} provider; see README.md for SEC-02 warnings.
`
}

function generateSmokeTest(
  capability: CapabilityManifest,
  provider: ProviderManifest,
  resolved: ResolvedEmailMetadata,
): string {
  const validEnv = smokeValidEnvLiteral(provider)
  const lines: string[] = []
  lines.push("import { describe, expect, it } from 'vitest'")
  lines.push(
    "import { EmailError, SendEmailInputSchema, type EmailService } from '@plughub_/email'",
  )
  lines.push("import { createEmailServiceFromEnv } from '../src/email.js'")
  if (resolved.mode === 'http') {
    lines.push("import { createApp } from '../src/app.js'")
  }
  lines.push('')
  lines.push(`const validEnv = ${validEnv} as Record<string, string | undefined>`)
  lines.push('')
  lines.push(
    `describe('generated ${capability.id} backend (${provider.id}, ${resolved.mode})', () => {`,
  )
  lines.push("  it('validates email input before sending', () => {")
  lines.push('    const input = {')
  lines.push("      from: { address: 'sender@example.com' },")
  lines.push("      to: [{ address: 'recipient@example.com' }],")
  lines.push("      subject: 'Hello',")
  lines.push("      text: 'Hello from the generated backend.',")
  lines.push('    }')
  lines.push('    expect(SendEmailInputSchema.safeParse(input).success).toBe(true)')
  lines.push('    expect(')
  lines.push(
    "      SendEmailInputSchema.safeParse({ ...input, subject: 'Hello\\r\\nBcc: injected@example.com' })",
  )
  lines.push('        .success,')
  lines.push('    ).toBe(false)')
  lines.push('  })')
  lines.push('')
  lines.push("  it('rejects invalid configuration with the canonical EmailError', () => {")
  lines.push('    expect(() => createEmailServiceFromEnv({})).toThrow(EmailError)')
  lines.push('    const service = createEmailServiceFromEnv(validEnv)')
  lines.push("    expect(typeof service.sendEmail).toBe('function')")
  lines.push("    expect(typeof service.getEmailStatus).toBe('function')")
  lines.push('  })')
  if (resolved.mode === 'http') {
    lines.push('')
    lines.push(
      "  it('wires the generated app and serves health without provider calls', async () => {",
    )
    lines.push('    const fakeService: EmailService = {')
    lines.push("      sendEmail: async () => { throw new Error('not used in health test') },")
    lines.push('      getEmailStatus: async () => undefined,')
    lines.push('    }')
    lines.push('    const app = createApp(fakeService, {')
    lines.push('      maxBodyBytes: 64,')
    lines.push('      requestTimeoutMs: 1000,')
    lines.push('      maxConcurrentRequests: 2,')
    lines.push('    })')
    lines.push("    const health = await app.request('/health')")
    lines.push('    expect(health.status).toBe(200)')
    lines.push('    expect(await health.json()).toEqual({ ok: true })')
    lines.push('')
    lines.push("    const oversized = await app.request('/emails', {")
    lines.push("      method: 'POST',")
    lines.push("      headers: { 'content-type': 'application/json' },")
    lines.push(`      body: JSON.stringify({ padding: 'x'.repeat(128) }),`)
    lines.push('    })')
    lines.push('    expect(oversized.status).toBe(413)')
    lines.push('  })')
  }
  lines.push('})')
  lines.push('')
  return lines.join('\n')
}

function generateTsconfig(): string {
  const config = {
    compilerOptions: {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      lib: ['ES2022'],
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,
      isolatedModules: true,
      declaration: true,
      declarationMap: true,
      sourceMap: true,
      noUncheckedIndexedAccess: true,
      noImplicitOverride: true,
      outDir: './dist',
      rootDir: './src',
      types: ['node'],
    },
    include: ['src/**/*'],
    exclude: ['dist', 'node_modules', 'tests/**/*'],
  }
  return `${JSON.stringify(config, null, 2)}\n`
}

export function buildEmailScaffoldPlan(options: {
  capability: CapabilityManifest
  provider: ProviderManifest
  mode?: EmailScaffoldMode
}): Omit<EmailScaffoldPlan, 'files'> & {
  files: Record<string, string>
  fileModes: Record<string, number>
} {
  const mode = validateEmailScaffoldMode(options.mode === undefined ? 'in-process' : options.mode)
  const { capability, provider } = options
  const resolved = resolveEmailMetadata(capability, provider, mode)
  const dependencyEntries = dependencyMap(resolved)
  const dependencies = Object.fromEntries(dependencyEntries)
  const devDependencies: Record<string, string> = {
    '@types/node': '^26.6.12',
    typescript: '^7.1.2',
    vitest: '^5.1.2',
  }
  if (mode === 'http') devDependencies.tsx = '^4.23.16'

  const scripts: Record<string, string> = {
    build: 'tsc',
    typecheck: 'tsc --noEmit',
    test: 'vitest run',
  }
  if (mode === 'http') {
    scripts.dev = 'tsx watch --env-file=.env src/main.ts'
    scripts.start = 'node --env-file=.env dist/main.js'
  }

  const pkg = {
    name: `plughub-backend-email-${provider.id}`,
    version: '0.0.0',
    private: true,
    type: 'module',
    engines: { node: '>=22.11' },
    scripts,
    dependencies,
    devDependencies,
  }

  const envExample = generateEnvExample(provider, mode)
  const generatedFiles = [
    '.env',
    '.env.example',
    'README.md',
    'backkit.json',
    'package.json',
    'src/email.ts',
    ...(mode === 'http' ? ['src/app.ts', 'src/main.ts'] : []),
    'tests/smoke.test.ts',
    'tsconfig.json',
  ].sort()

  const metadata = {
    generator: 'backkit',
    generatorVersion: readCliVersion(),
    capability: capability.id,
    capabilityVersion: capability.version,
    provider: provider.id,
    providerVersion: provider.version,
    mode,
    packages: {
      canonical: resolved.canonical,
      provider: resolved.providerPackage,
      integration: resolved.integration ?? null,
      hostDependencies: resolved.hostDependencies,
    },
    dependencies,
    generatedFiles,
    installedAt: new Date().toISOString(),
  }

  const files: Record<string, string> = {
    '.env.example': envExample,
    'README.md': generateReadme(provider, resolved, capability),
    'backkit.json': `${JSON.stringify(metadata, null, 2)}\n`,
    'package.json': `${JSON.stringify(pkg, null, 2)}\n`,
    'src/email.ts': generateSrcEmail(provider, resolved),
    'tests/smoke.test.ts': generateSmokeTest(capability, provider, resolved),
    'tsconfig.json': generateTsconfig(),
  }
  if (mode === 'http') {
    files['src/app.ts'] = generateSrcApp(provider)
    files['src/main.ts'] = generateSrcMain(provider)
  }

  const fileModes: Record<string, number> = {}
  return {
    mode,
    capability,
    provider,
    canonical: resolved.canonical,
    providerPackage: resolved.providerPackage,
    integration: resolved.integration,
    hostDependencies: resolved.hostDependencies,
    dependencies,
    devDependencies,
    packages: {
      canonical: resolved.canonical,
      provider: resolved.providerPackage,
      integration: resolved.integration,
      hostDependencies: resolved.hostDependencies,
    },
    files,
    fileModes,
    envExample,
    generatedFiles,
    dependencyList: dependencyEntries.map(([name, range]) => `${name}@${range}`),
  }
}
