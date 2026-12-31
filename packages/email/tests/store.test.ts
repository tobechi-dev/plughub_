import { describe, expect, it } from 'vitest'
import {
  createInMemoryStore,
  DEFAULT_STORE_MAX_ENTRIES,
  DEFAULT_STORE_TTL_MS,
  type EmailRecord,
  type EmailStore,
} from '../src/index.js'

function record(id: string): EmailRecord {
  const timestamp = '2026-01-01T00:00:00.000Z'
  return {
    id,
    status: 'sent',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

describe('email in-memory store', () => {
  it('uses bounded defaults with a 24-hour TTL', () => {
    expect(DEFAULT_STORE_MAX_ENTRIES).toBe(1000)
    expect(DEFAULT_STORE_TTL_MS).toBe(24 * 60 * 60 * 1000)

    let now = 0
    const store = createInMemoryStore({ now: () => now })
    for (let index = 0; index < DEFAULT_STORE_MAX_ENTRIES + 1; index += 1) {
      store.save(record(`msg-${index}`))
    }
    expect(store.size()).toBe(DEFAULT_STORE_MAX_ENTRIES)
    expect(store.get('msg-0')).toBeUndefined()
    expect(store.get('msg-1')).toBeDefined()
    expect(store.get(`msg-${DEFAULT_STORE_MAX_ENTRIES}`)).toBeDefined()

    now = DEFAULT_STORE_TTL_MS - 1
    expect(store.get('msg-1')).toBeDefined()
    now = DEFAULT_STORE_TTL_MS
    expect(store.get('msg-1')).toBeUndefined()
  })

  it('prunes expired records and evicts the oldest entry first', () => {
    let now = 1000
    const store = createInMemoryStore({ maxEntries: 2, ttlMs: 100, now: () => now })

    store.save(record('first'))
    now = 1010
    store.save(record('second'))
    expect(store.size()).toBe(2)

    now = 1050
    store.save(record('third'))
    expect(store.size()).toBe(2)
    expect(store.get('first')).toBeUndefined()
    expect(store.get('second')?.id).toBe('second')
    expect(store.get('third')?.id).toBe('third')

    now = 1110
    expect(store.size()).toBe(1)
    expect(store.get('second')).toBeUndefined()
    expect(store.get('third')?.id).toBe('third')

    now = 1160
    store.prune()
    expect(store.size()).toBe(0)
  })

  it('returns defensive copies of stored records', () => {
    const store = createInMemoryStore()
    const original = record('msg-copy')
    store.save(original)
    original.status = 'delivered'

    const stored = store.get('msg-copy')
    expect(stored?.status).toBe('sent')
    if (stored) stored.status = 'failed'
    expect(store.get('msg-copy')?.status).toBe('sent')
  })

  it('clones nested error objects on save and get independently', () => {
    const store = createInMemoryStore()
    const original = {
      ...record('msg-error-copy'),
      error: { code: 'provider_error', message: 'original' },
    } as EmailRecord
    store.save(original)
    if (!original.error) throw new Error('Expected original error object')

    original.error.message = 'mutated-after-save'
    expect(store.get('msg-error-copy')?.error).toEqual({
      code: 'provider_error',
      message: 'original',
    })
    expect(store.get('msg-error-copy')?.error).not.toBe(original.error)

    const firstRead = store.get('msg-error-copy')
    if (!firstRead?.error) throw new Error('Expected stored error object')
    firstRead.error.message = 'mutated-after-get'
    expect(store.get('msg-error-copy')?.error?.message).toBe('original')

    const secondRead = store.get('msg-error-copy')
    expect(secondRead?.error).not.toBe(firstRead.error)
    if (!secondRead?.error) throw new Error('Expected second stored error object')
    secondRead.error.code = 'changed'
    expect(store.get('msg-error-copy')?.error?.code).toBe('provider_error')
  })

  it('validates store bounds', () => {
    expect(() => createInMemoryStore({ maxEntries: 0 })).toThrow(RangeError)
    expect(() => createInMemoryStore({ maxEntries: 1.5 })).toThrow(RangeError)
    expect(() => createInMemoryStore({ ttlMs: 0 })).toThrow(RangeError)
    expect(() => createInMemoryStore({ ttlMs: Number.NaN })).toThrow(RangeError)
  })

  it('implements the injectable EmailStore contract', () => {
    const injected: EmailStore = {
      save: () => {},
      get: () => undefined,
    }
    expect(injected.save(record('x'))).toBeUndefined()
    expect(injected.get('x')).toBeUndefined()
  })
})
