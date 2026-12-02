// WHATWG-style WebSocket over nitro-networking's WebSocket, for socket.io-client / engine.io.
// Import this module FIRST (before socket.io-client) so engine.io sees globalThis.WebSocket.
import { WebSocket as NitroWebSocket } from 'nitro-networking'

type Handler = ((event: any) => void) | null

class WebSocketShim {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  readyState = 0
  binaryType: 'arraybuffer' | 'blob' = 'arraybuffer'
  readonly protocol = ''
  readonly extensions = ''
  bufferedAmount = 0
  onopen: Handler = null
  onmessage: Handler = null
  onerror: Handler = null
  onclose: Handler = null
  private readonly socket: NitroWebSocket
  private sendChain: Promise<void> = Promise.resolve()
  private closedNotified = false

  constructor(readonly url: string, _protocols?: string | string[]) {
    // Note: custom headers (engine.io extraHeaders) cannot be sent; put auth in the query or socket.io `auth`.
    this.socket = new NitroWebSocket(url)
    this.socket.addOnOpenedListener(() => {
      this.readyState = 1
      this.onopen?.({ type: 'open', target: this })
    })
    this.socket.addOnMessageReceivedListener((data) => {
      this.onmessage?.({ type: 'message', data, target: this })
    })
    this.socket.addOnErrorListener((error) => {
      this.onerror?.({ type: 'error', message: error.message, error, target: this })
    })
    this.socket.addOnClosedListener(() => this.notifyClosed(1000, ''))
  }

  send(data: string | ArrayBuffer | ArrayBufferView): void {
    if (this.readyState !== 1) throw new Error('WebSocket is not open')
    const payload = typeof data === 'string' || data instanceof ArrayBuffer
      ? data
      : (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
    // Nitro send() is async; chain to preserve frame order.
    this.sendChain = this.sendChain.then(() => this.socket.send(payload)).catch((error: unknown) => {
      this.onerror?.({ type: 'error', message: String(error), error, target: this })
    })
  }

  close(code = 1000, reason = ''): void {
    if (this.readyState >= 2) return
    this.readyState = 2
    this.socket.close()
    this.notifyClosed(code, reason)
  }

  private notifyClosed(code: number, reason: string) {
    if (this.closedNotified) return
    this.closedNotified = true
    this.readyState = 3
    this.onclose?.({ type: 'close', code, reason, wasClean: code === 1000, target: this })
  }
}

;(globalThis as Record<string, unknown>).WebSocket = WebSocketShim
export {}
