import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createStorageService,
  DEFAULT_PRESIGN_EXPIRY_SECONDS,
  loadConfig,
  StorageError,
} from '../src/index.js'

const { mockSend, mockGetSignedUrl, mockDestroy } = vi.hoisted(() => ({
  mockSend: vi.fn(),
  mockGetSignedUrl: vi.fn(),
  mockDestroy: vi.fn(),
}))

vi.mock('@aws-sdk/client-s3', () => {
  class Command {
    constructor(public readonly input: Record<string, unknown>) {}
  }
  return {
    S3Client: class {
      send = mockSend
      destroy = mockDestroy
    },
    PutObjectCommand: class extends Command {},
    DeleteObjectCommand: class extends Command {},
    GetObjectCommand: class extends Command {},
  }
})

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: mockGetSignedUrl,
}))

const config = {
  endpoint: 'http://localhost:9000',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  region: 'us-east-1',
}

function commandInput(callIndex = 0): Record<string, unknown> {
  const call = mockSend.mock.calls[callIndex]
  if (!call) throw new Error(`missing mockSend call at index ${callIndex}`)
  return (call[0] as { input: Record<string, unknown> }).input
}

describe('S3 config validation', () => {
  it('loads env config with defaults and validates S3_* names', () => {
    expect(
      loadConfig({
        S3_ENDPOINT: ' https://s3.example.com ',
        S3_ACCESS_KEY_ID: ' key ',
        S3_SECRET_ACCESS_KEY: 'secret',
      }),
    ).toEqual({
      endpoint: 'https://s3.example.com',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      region: 'us-east-1',
      presignExpiresInSeconds: DEFAULT_PRESIGN_EXPIRY_SECONDS,
    })

    expect(
      loadConfig({
        S3_ENDPOINT: 'http://localhost:9000',
        S3_ACCESS_KEY_ID: 'key',
        S3_SECRET_ACCESS_KEY: 'secret',
        S3_REGION: 'eu-west-1',
        S3_PRESIGN_EXPIRY_SECONDS: '600',
      }),
    ).toMatchObject({ region: 'eu-west-1', presignExpiresInSeconds: 600 })

    const missing = (() => {
      try {
        loadConfig({})
      } catch (error) {
        return error as StorageError
      }
      throw new Error('expected throw')
    })()
    expect(missing).toBeInstanceOf(StorageError)
    expect(missing.code).toBe('configuration_error')
    expect(missing.message).toContain('S3_ENDPOINT')
    expect(missing.message).toContain('S3_ACCESS_KEY_ID')
    expect(missing.message).toContain('S3_SECRET_ACCESS_KEY')

    for (const [env, label] of [
      [
        { S3_ENDPOINT: 'ftp://localhost:21', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' },
        'S3_ENDPOINT',
      ],
      [
        { S3_ENDPOINT: 'not-a-url', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' },
        'S3_ENDPOINT',
      ],
      [
        { S3_ENDPOINT: 'http://localhost', S3_ACCESS_KEY_ID: ' ', S3_SECRET_ACCESS_KEY: 's' },
        'S3_ACCESS_KEY_ID',
      ],
      [
        { S3_ENDPOINT: 'http://localhost', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: '   ' },
        'S3_SECRET_ACCESS_KEY',
      ],
      [
        {
          S3_ENDPOINT: 'http://localhost',
          S3_ACCESS_KEY_ID: 'k',
          S3_SECRET_ACCESS_KEY: 's',
          S3_REGION: 'bad region',
        },
        'S3_REGION',
      ],
      [
        {
          S3_ENDPOINT: 'http://localhost',
          S3_ACCESS_KEY_ID: 'k',
          S3_SECRET_ACCESS_KEY: 's',
          S3_PRESIGN_EXPIRY_SECONDS: 'abc',
        },
        'S3_PRESIGN_EXPIRY_SECONDS',
      ],
      [
        {
          S3_ENDPOINT: 'http://localhost',
          S3_ACCESS_KEY_ID: 'k',
          S3_SECRET_ACCESS_KEY: 's',
          S3_PRESIGN_EXPIRY_SECONDS: '604801',
        },
        'S3_PRESIGN_EXPIRY_SECONDS',
      ],
    ] as const) {
      expect(() => loadConfig(env)).toThrowError(new RegExp(label))
    }
  })

  it('validates direct config in createStorageService and applies region default', () => {
    expect(() =>
      createStorageService({
        endpoint: 'not-a-url',
        accessKeyId: '',
        secretAccessKey: '',
        region: '',
      }),
    ).toThrowError(/S3_ENDPOINT[\s\S]*S3_ACCESS_KEY_ID[\s\S]*S3_SECRET_ACCESS_KEY/)

    expect(() => createStorageService({ ...config, endpoint: 'ftp://127.0.0.1:21' })).toThrowError(
      /S3_ENDPOINT/,
    )

    expect(() => createStorageService({ ...config, region: '  ' })).toThrowError(/S3_REGION/)

    expect(() => createStorageService({ ...config, presignExpiresInSeconds: 0 })).toThrowError(
      /S3_PRESIGN_EXPIRY_SECONDS/,
    )

    const storage = createStorageService({
      endpoint: 'http://localhost:9000',
      accessKeyId: 'k',
      secretAccessKey: 's',
    })
    expect(storage).toBeDefined()
  })
})

describe('S3 Storage Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSignedUrl.mockImplementation(
      async (_client: unknown, _command: unknown, options: { expiresIn: number }) =>
        `https://signed.example/?expires=${options.expiresIn}`,
    )
  })

  it('uploads a file and returns bucket/key/etag/version/content type metadata', async () => {
    mockSend.mockResolvedValueOnce({ ETag: '"etag-1"', VersionId: 'version-1' })
    const storage = createStorageService(config)
    const body = Buffer.from('hello')

    const result = await storage.uploadFile('my-bucket', 'hello.txt', body, 'text/plain')

    expect(result).toEqual({
      bucket: 'my-bucket',
      key: 'hello.txt',
      etag: '"etag-1"',
      versionId: 'version-1',
      contentType: 'text/plain',
    })
    expect(mockSend).toHaveBeenCalledOnce()
    expect(commandInput()).toEqual({
      Bucket: 'my-bucket',
      Key: 'hello.txt',
      Body: body,
      ContentType: 'text/plain',
    })
  })

  it('defaults upload content type to application/octet-stream and accepts Uint8Array', async () => {
    mockSend.mockResolvedValueOnce({})
    const storage = createStorageService(config)
    const result = await storage.uploadFile('my-bucket', 'empty.bin', new Uint8Array())
    expect(result.contentType).toBe('application/octet-stream')
    expect(commandInput().ContentType).toBe('application/octet-stream')
  })

  it('generates a download url using default and configured expiry', async () => {
    const storage = createStorageService(config)
    const url = await storage.getDownloadUrl('my-bucket', 'hello.txt')
    expect(url).toBe(`https://signed.example/?expires=${DEFAULT_PRESIGN_EXPIRY_SECONDS}`)
    expect(mockGetSignedUrl).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), {
      expiresIn: 3600,
    })

    const custom = createStorageService({ ...config, presignExpiresInSeconds: 600 })
    await custom.getDownloadUrl('my-bucket', 'hello.txt')
    expect(mockGetSignedUrl).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), {
      expiresIn: 600,
    })

    await custom.getDownloadUrl('my-bucket', 'hello.txt', { expiresInSeconds: 60 })
    expect(mockGetSignedUrl).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), {
      expiresIn: 60,
    })

    for (const invalid of [0, -1, 604801, 1.5, Number.NaN]) {
      const error = await custom
        .getDownloadUrl('my-bucket', 'hello.txt', { expiresInSeconds: invalid })
        .catch((e) => e)
      expect(error).toBeInstanceOf(StorageError)
      expect(error.code).toBe('invalid_expiry')
    }
    expect(mockGetSignedUrl).toHaveBeenCalledTimes(3)
  })

  it('deletes a file', async () => {
    mockSend.mockResolvedValueOnce({})
    const storage = createStorageService(config)
    await storage.deleteFile('my-bucket', 'hello.txt')
    expect(mockSend).toHaveBeenCalledOnce()
    expect(commandInput()).toEqual({ Bucket: 'my-bucket', Key: 'hello.txt' })
  })

  it('rejects invalid buckets before calling the SDK', async () => {
    const storage = createStorageService(config)
    const invalidBuckets = [
      '',
      'ab',
      'UPPER',
      'bad_bucket',
      'a..b',
      '192.168.1.1',
      '-leading',
      'trailing-',
      'a'.repeat(64),
    ]
    for (const bucket of invalidBuckets) {
      for (const call of [
        () => storage.uploadFile(bucket, 'a.txt', Buffer.from('x')),
        () => storage.getDownloadUrl(bucket, 'a.txt'),
        () => storage.deleteFile(bucket, 'a.txt'),
      ]) {
        const error = await call().catch((e) => e)
        expect(error).toBeInstanceOf(StorageError)
        expect(error.code).toBe('invalid_bucket')
      }
    }
    expect(mockSend).not.toHaveBeenCalled()
    expect(mockGetSignedUrl).not.toHaveBeenCalled()
  })

  it('rejects unsafe keys before calling the SDK', async () => {
    const storage = createStorageService(config)
    const invalidKeys = [
      '',
      '../secret.txt',
      'a/../../escape.txt',
      '/absolute.txt',
      'a//b.txt',
      'a\\b.txt',
      'a/./b.txt',
      'line\r\nbreak.txt',
      'nul\u0000byte.txt',
      'x'.repeat(1025),
    ]
    for (const key of invalidKeys) {
      for (const call of [
        () => storage.uploadFile('my-bucket', key, Buffer.from('x')),
        () => storage.getDownloadUrl('my-bucket', key),
        () => storage.deleteFile('my-bucket', key),
      ]) {
        const error = await call().catch((e) => e)
        expect(error).toBeInstanceOf(StorageError)
        expect(error.code).toBe('invalid_key')
      }
    }
    expect(mockSend).not.toHaveBeenCalled()
    expect(mockGetSignedUrl).not.toHaveBeenCalled()
  })

  it('rejects invalid bodies and content types before calling the SDK', async () => {
    const storage = createStorageService(config)
    const badBody = await storage
      .uploadFile('my-bucket', 'a.txt', 'not-bytes' as unknown as Buffer)
      .catch((e) => e)
    expect(badBody).toBeInstanceOf(StorageError)
    expect(badBody.code).toBe('invalid_body')

    for (const contentType of ['', 'text/plain\r\nX: y', '\u0000', 'a'.repeat(256)]) {
      const error = await storage
        .uploadFile('my-bucket', 'a.txt', Buffer.from('x'), contentType)
        .catch((e) => e)
      expect(error).toBeInstanceOf(StorageError)
      expect(error.code).toBe('invalid_content_type')
    }
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('accepts safe keys with spaces, unicode, and special characters', async () => {
    mockSend.mockResolvedValue({})
    const storage = createStorageService(config)
    const keys = [
      'folder/unnamed file (1) #?.txt',
      'unicodé/文件.txt',
      'a/b/c',
      'percent%20literal.txt',
    ]
    for (const key of keys) {
      await storage.uploadFile('my-bucket', key, Buffer.from('x'))
    }
    expect(mockSend).toHaveBeenCalledTimes(keys.length)
    for (let i = 0; i < keys.length; i += 1) {
      expect(commandInput(i).Key).toBe(keys[i])
    }
  })

  it('exposes close/destroy/dispose cleanup aliases', () => {
    const storage = createStorageService(config)
    storage.close()
    storage.destroy()
    storage.dispose()
    expect(mockDestroy).toHaveBeenCalledTimes(3)
  })
})
