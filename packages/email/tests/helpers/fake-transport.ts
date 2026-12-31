import type { OutgoingMail, Transport, TransportSendOptions } from '../../src/transport.js'

export interface FakeTransport extends Transport {
  sent: OutgoingMail[]
  sendOptions: Array<TransportSendOptions | undefined>
  failNext: unknown
  setNextId(id: unknown): void
}

export function createFakeTransport(): FakeTransport {
  const sent: OutgoingMail[] = []
  const sendOptions: Array<TransportSendOptions | undefined> = []
  let counter = 0
  let hasNextId = false
  let nextId: unknown

  return {
    sent,
    sendOptions,
    failNext: null,
    setNextId(id: unknown) {
      hasNextId = true
      nextId = id
    },
    async send(mail, options) {
      sendOptions.push(options)
      if (this.failNext) {
        const error = this.failNext
        this.failNext = null
        throw error
      }
      sent.push(mail)
      counter += 1
      if (hasNextId) {
        const id = nextId
        hasNextId = false
        nextId = undefined
        return { id: id as string }
      }
      return { id: `<fake-${counter}@plughub.local>` }
    },
  }
}
