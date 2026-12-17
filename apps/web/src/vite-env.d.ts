/// <reference types="vite/client" />

declare module 'virtual:plughub-registry' {
  import type { RegistrySnapshot } from './lib/registry-types'

  const snapshot: RegistrySnapshot
  export default snapshot
}
