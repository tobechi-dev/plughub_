import { readFileSync } from 'node:fs'

export function readCliVersion(
  packageJsonUrl: URL = new URL('../../package.json', import.meta.url),
): string {
  const parsed = JSON.parse(readFileSync(packageJsonUrl, 'utf8')) as { version?: unknown }
  if (typeof parsed.version !== 'string' || parsed.version.length === 0) {
    throw new Error(`Invalid CLI package version in ${packageJsonUrl.pathname}`)
  }
  return parsed.version
}
