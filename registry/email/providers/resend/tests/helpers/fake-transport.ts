import type { OutgoingMail, Transport, TransportSendOptions } from '../../src/transport.js'

export interface FakeTransport extends Transport {
  sent: OutgoingMail[]
  sendOptions: Array<TransportSendOptions | undefined>
  failNext: unknown
}

export function createFakeTransport(): FakeTransport {
  const sent: OutgoingMail[] = []
  const sendOptions: Array<TransportSendOptions | undefined> = []
  let counter = 0

  return {
    sent,
    sendOptions,
    failNext: null,
    async send(mail, options) {
      sendOptions.push(options)
      if (this.failNext) {
        const error = this.failNext
        this.failNext = null
        throw error
      }
      sent.push(mail)
      counter += 1
      return { id: `<fake-${counter}@plughub.local>` }
    },
  }
}
