// Connection to the Priced In server: a WebSocket for mic audio out and cards
// in, plus plain HTTP for state and typed text. Reconnects on its own.

import type { Card } from '../../shared/card.ts'

export type ServerMessage =
  | { type: 'hello'; cards: Card[]; setup: { missing: string[]; telegram: boolean; bot?: boolean } }
  | { type: 'card'; card: Card }
  | { type: 'transcript'; text: string }
  | { type: 'nomarket'; claim: string }
  | { type: 'ack'; ok: boolean; action?: string; message: string }
  | { type: 'error'; message: string }

export interface Position {
  id: string
  claim: string
  question: string
  side: 'YES' | 'NO'
  entry: number
  stake: number
  now: number | null
  pnl: number | null
  url: string
}

export interface ServerState {
  cards: Card[]
  transcript: string[]
  positions: Position[]
  setup: { missing: string[]; telegram: boolean; bot?: boolean; minConfidence: number }
}

export class Link {
  private ws: WebSocket | null = null
  private retry = 1000
  private closed = false

  constructor(
    private readonly baseUrl: string,
    private readonly onMessage: (msg: ServerMessage) => void,
    private readonly onConnection: (up: boolean) => void,
  ) {
    this.open()
  }

  get up(): boolean {
    return this.ws?.readyState === WebSocket.OPEN
  }

  private open() {
    const wsUrl = this.baseUrl.replace(/^http/, 'ws') + '/live'
    const ws = new WebSocket(wsUrl)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onopen = () => {
      this.retry = 1000
      this.onConnection(true)
    }
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return
      try {
        this.onMessage(JSON.parse(e.data) as ServerMessage)
      } catch {
        /* ignore malformed frames */
      }
    }
    ws.onclose = () => {
      this.onConnection(false)
      if (this.closed) return
      setTimeout(() => this.open(), this.retry)
      this.retry = Math.min(this.retry * 2, 15000)
    }
    ws.onerror = () => ws.close()
  }

  sendAudio(pcm: Uint8Array) {
    if (this.up) this.ws!.send(pcm)
  }

  send(message: object) {
    if (this.up) this.ws!.send(JSON.stringify(message))
  }

  async state(): Promise<ServerState> {
    const res = await fetch(`${this.baseUrl}/api/state`)
    if (!res.ok) throw new Error(`Server answered ${res.status}`)
    return (await res.json()) as ServerState
  }

  async say(text: string): Promise<Card[]> {
    const res = await fetch(`${this.baseUrl}/api/utterance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    const body = (await res.json()) as { cards?: Card[]; error?: string }
    if (!res.ok) throw new Error(body.error ?? `Server answered ${res.status}`)
    return body.cards ?? []
  }

  close() {
    this.closed = true
    this.ws?.close()
  }
}
