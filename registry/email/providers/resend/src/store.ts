import type { EmailRecord } from './schemas.js'

export interface EmailStore {
  save(record: EmailRecord): void
  get(id: string): EmailRecord | undefined
}

export interface InMemoryStoreOptions {
  /** Maximum number of records retained; oldest entries are evicted first. */
  maxEntries?: number
  /** Record time-to-live in milliseconds. Defaults to 24 hours. */
  ttlMs?: number
  /** Clock override, primarily for tests. */
  now?: () => number
}

export interface InMemoryEmailStore extends EmailStore {
  size(): number
  prune(): void
}

export const DEFAULT_STORE_MAX_ENTRIES = 1000
export const DEFAULT_STORE_TTL_MS = 24 * 60 * 60 * 1000

export function createInMemoryStore(options: InMemoryStoreOptions = {}): InMemoryEmailStore {
  const maxEntries = options.maxEntries ?? DEFAULT_STORE_MAX_ENTRIES
  const ttlMs = options.ttlMs ?? DEFAULT_STORE_TTL_MS
  const now = options.now ?? Date.now

  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError('maxEntries must be a positive integer')
  }
  if (!Number.isFinite(ttlMs) || ttlMs < 1) {
    throw new RangeError('ttlMs must be a positive number')
  }

  const records = new Map<string, { record: EmailRecord; expiresAt: number }>()

  function prune(): void {
    const currentTime = now()
    for (const [id, entry] of records) {
      if (entry.expiresAt <= currentTime) {
        records.delete(id)
      }
    }
  }

  return {
    save(record) {
      prune()
      const expiresAt = now() + ttlMs
      records.delete(record.id)
      while (records.size >= maxEntries) {
        const oldestKey = records.keys().next().value
        if (oldestKey === undefined) break
        records.delete(oldestKey)
      }
      records.set(record.id, { record: { ...record }, expiresAt })
    },

    get(id) {
      prune()
      const entry = records.get(id)
      if (!entry) return undefined
      return { ...entry.record }
    },

    size() {
      prune()
      return records.size
    },

    prune,
  }
}

export interface EmailServiceOptions {
  store?: EmailStore
  now?: () => Date
}

export function resolveEmailStore(options?: EmailServiceOptions | EmailStore): EmailStore {
  if (!options) return createInMemoryStore()
  if (
    typeof (options as EmailStore).save === 'function' &&
    typeof (options as EmailStore).get === 'function'
  ) {
    return options as EmailStore
  }
  return (options as EmailServiceOptions).store ?? createInMemoryStore()
}
