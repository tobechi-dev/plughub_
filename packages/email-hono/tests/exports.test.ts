import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as honoAdapter from '../src/index.js'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  exports: Record<string, unknown>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  files: string[]
  sideEffects: boolean
  type: string
}

describe('@plughub_/email-hono public surface', () => {
  it('declares only the expected package exports and metadata', () => {
    expect(Object.keys(manifest.exports).sort()).toEqual(['.', './package.json'])
    expect(manifest.exports['.']).toEqual({
      types: './dist/index.d.ts',
      import: './dist/index.js',
    })
    expect(manifest.exports['./package.json']).toBe('./package.json')
    expect(JSON.stringify(manifest.exports)).not.toContain('*')
    expect(manifest.dependencies).toEqual({
      '@plughub_/email': 'workspace:^',
      hono: '^5.0.3',
    })
    expect(manifest.sideEffects).toBe(false)
    expect(manifest.type).toBe('module')
    expect(manifest.files).toEqual(['dist', 'README.md', 'CHANGELOG.md', 'LICENSE'])
  })

  it('exports only createEmailApp and no createServer or server bootstrap', () => {
    expect(Object.keys(honoAdapter)).toEqual(['createEmailApp'])
    expect(honoAdapter).not.toHaveProperty('createServer')
    expect(honoAdapter).not.toHaveProperty('createAdapter')
  })
})
