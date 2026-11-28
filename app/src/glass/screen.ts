// The glasses screen: two pictures on top, three text lines below, and a
// full-screen touch layer behind everything (pictures cannot take taps).
//
//   ┌───────────────┬───────────────┐
//   │  left picture │ right picture │   0..144
//   ├───────────────┴───────────────┤
//   │  claim  (brightest)           │   148..216
//   │  details (dimmer)             │   216..256
//   │  controls (dimmest)           │   256..288
//   └───────────────────────────────┘

import {
  CreateStartUpPageContainer,
  formatEvenHubPageContainerValidationError,
  validateEvenHubPageContainer,
  ImageContainerProperty,
  RebuildPageContainer,
  ImageRawDataUpdate,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import type { Card } from '../../../shared/card.ts'
import { cardScreen, glassesCard, LINE, LISTEN_SECONDS, listeningScreen, listeningScreenText, wrap, type ScreenText } from '../../../shared/format.ts'
import { drawChart, drawCheck, drawConfirm, drawListening, drawMark, drawNoMarket, drawOdds, IMG_H, IMG_W } from './draw.ts'

export type View =
  | { kind: 'card'; card: Card; index: number; total: number }
  | { kind: 'listening'; paused: boolean; heard: string; cards: number; secondsLeft: number | null }
  | { kind: 'confirm'; title: string; detail: string; claim?: string }
  | { kind: 'calibrate' }
  | { kind: 'nomarket'; claim: string }

const TOUCH = { id: 1, name: 'touch' }
const CLAIM = { id: 2, name: 'claim' }
const META = { id: 3, name: 'meta' }
const HINT = { id: 4, name: 'hint' }
const LEFT = { id: 5, name: 'left' }
const RIGHT = { id: 6, name: 'right' }

// Every container needs its own layer number (the SDK rejects duplicates):
// the touch layer at the back, then text, then pictures on top.
const LAYER: Record<string, number> = { touch: 0, claim: 1, meta: 2, hint: 3, left: 4, right: 5 }

/**
 * Layouts from richest to plainest. Firmware and simulator versions differ in
 * what they accept, so the app tries each in turn and keeps the first one the
 * glasses really draw.
 */
export interface Style {
  name: string
  layers: boolean
  brightness: boolean
  pictures: boolean
}
export const STYLES: Style[] = [
  { name: 'full', layers: true, brightness: true, pictures: true },
  { name: 'no layers', layers: false, brightness: true, pictures: true },
  { name: 'no brightness', layers: false, brightness: false, pictures: true },
  { name: 'text only', layers: false, brightness: false, pictures: false },
]

const text = (style: Style, slot: { id: number; name: string }, y: number, h: number, brightness: number, capture = 0) =>
  new TextContainerProperty({
    xPosition: 0,
    yPosition: y,
    width: 576,
    height: h,
    borderWidth: 0,
    borderColor: 0,
    paddingLength: capture ? 0 : 6,
    containerID: slot.id,
    containerName: slot.name,
    content: ' ',
    isEventCapture: capture,
    ...(style.brightness ? { textColor: brightness } : {}),
    ...(style.layers ? { zOrderIndex: LAYER[slot.name] } : {}),
  })

const image = (style: Style, slot: { id: number; name: string }, x: number) =>
  new ImageContainerProperty({
    xPosition: x,
    yPosition: 0,
    width: IMG_W,
    height: IMG_H,
    containerID: slot.id,
    containerName: slot.name,
    ...(style.layers ? { zOrderIndex: LAYER[slot.name] } : {}),
  })

function containers(style: Style) {
  if (!style.pictures) {
    // Plain text: one block filling the screen, as in the first version.
    return { containerTotalNum: 2, textObject: [text(style, TOUCH, 0, 288, 0, 1), text(style, CLAIM, 0, 288, 4)] }
  }
  return {
    containerTotalNum: 6,
    textObject: [text(style, TOUCH, 0, 288, 0, 1), text(style, CLAIM, 148, 68, 4), text(style, META, 216, 40, 3), text(style, HINT, 256, 32, 2)],
    imageObject: [image(style, LEFT, 0), image(style, RIGHT, IMG_W)],
  }
}

/** One picture area. Sends only the newest picture, one at a time, and skips repeats. */
class Picture {
  private shown = ''
  private wanted: { key: string; draw: () => Promise<Uint8Array> } | null = null
  private busy = false

  constructor(
    private readonly bridge: EvenAppBridge,
    private readonly slot: { id: number; name: string },
    private readonly queue: { run: (job: () => Promise<void>) => Promise<void> },
  ) {}

  set(key: string, draw: () => Promise<Uint8Array>) {
    if (key === this.shown && !this.busy) return
    this.wanted = { key, draw }
    void this.pump()
  }

  private async pump() {
    if (this.busy) return
    this.busy = true
    while (this.wanted) {
      const job = this.wanted
      this.wanted = null
      if (job.key === this.shown) continue
      await this.queue.run(async () => {
        const bytes = await job.draw()
        const result = await this.bridge.updateImageRawData(
          new ImageRawDataUpdate({ containerID: this.slot.id, containerName: this.slot.name, imageData: bytes }),
        )
        if (String(result) === 'success' || Number(result) === 0) this.shown = job.key
        else console.warn(`picture ${this.slot.name}:`, result)
      })
    }
    this.busy = false
  }
}

export class GlassScreen {
  private texts: ScreenText = { claim: '', meta: '', hint: '' }
  private note = ''
  private noteTimer: number | undefined
  private view: View | null = null
  // Bluetooth picture transfers must not overlap: both pictures share one queue.
  private chain: Promise<void> = Promise.resolve()
  private readonly queue = { run: (job: () => Promise<void>) => (this.chain = this.chain.then(job, job)) }
  private left: Picture
  private right: Picture

  constructor(private readonly bridge: EvenAppBridge) {
    this.left = new Picture(bridge, LEFT, this.queue)
    this.right = new Picture(bridge, RIGHT, this.queue)
  }

  /** The page for a style, checked against the SDK's own rules before it is sent. */
  static page(style: Style = STYLES[0]): CreateStartUpPageContainer {
    const page = new CreateStartUpPageContainer(containers(style))
    const check = validateEvenHubPageContainer(page)
    if (!check.valid) throw new Error(formatEvenHubPageContainerValidationError(check))
    return page
  }

  style: Style = STYLES[0]

  /**
   * Creates the richest layout the glasses actually draw. "Success" from the
   * create call is not trusted: each layout is checked by writing to its text
   * line, which fails when the glasses quietly dropped the page.
   * Returns the style in use.
   */
  async create(): Promise<Style> {
    let first = true
    for (const style of STYLES) {
      try {
        if (first) await this.bridge.createStartUpPageContainer(GlassScreen.page(style))
        else await this.bridge.rebuildPageContainer(new RebuildPageContainer(containers(style)))
        first = false
        const drawn = await this.bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: CLAIM.id, containerName: CLAIM.name, content: ' ' }))
        if (drawn) {
          this.style = style
          return style
        }
        console.warn(`Glasses layout "${style.name}" was not drawn, trying a simpler one`)
      } catch (err) {
        first = false
        console.warn(`Glasses layout "${style.name}" failed:`, err)
      }
    }
    throw new Error('The glasses did not accept any layout')
  }

  show(view: View) {
    this.view = view
    if (!this.style.pictures) {
      // Plain text fallback: everything in the one block.
      this.texts = {
        claim:
          view.kind === 'card'
            ? glassesCard(view.card, { index: view.index, total: view.total })
            : view.kind === 'listening'
              ? listeningScreen(view.paused, view.heard, view.secondsLeft)
              : view.kind === 'confirm'
                ? `${view.title}\n\n${view.detail}`
                : view.kind === 'nomarket'
                  ? `NO MARKET FOR THIS YET\n\n"${view.claim}"\n\nNobody is betting on it.`
                : 'TEACH IT YOUR NOD\n\nNod three times now,\nslowly, like saying yes.',
        meta: '',
        hint: '',
      }
      void this.writeTexts()
      return
    }
    switch (view.kind) {
      case 'card': {
        const c = view.card
        this.left.set(`odds:${c.id}`, () => drawOdds(c))
        this.right.set(`chart:${c.id}`, () => drawChart(c))
        this.texts = cardScreen(c, { index: view.index, total: view.total })
        break
      }
      case 'listening': {
        this.left.set('mark', drawMark)
        // The countdown ring redraws every 5 seconds; the text counts every second.
        const left = view.secondsLeft
        const ring = left === null || view.paused ? null : Math.ceil(left / 5) * 5
        this.right.set(`listen:${view.paused}:${ring}`, () => drawListening(view.paused, ring, LISTEN_SECONDS))
        this.texts = listeningScreenText(view.paused, view.heard, view.cards, left)
        break
      }
      case 'confirm':
        this.left.set('check', drawCheck)
        this.right.set(`confirm:${view.title}:${view.detail}`, () => drawConfirm(view.title, view.detail))
        this.texts = { claim: view.claim ? wrap(`"${view.claim}"`, LINE, 2).join('\n') : '', meta: '', hint: '' }
        break
      case 'nomarket':
        this.left.set('nomarket', drawNoMarket)
        this.right.set('confirm:No market:for this yet', () => drawConfirm('No market', 'for this yet'))
        this.texts = { claim: wrap(`"${view.claim}"`, LINE, 2).join('\n'), meta: 'Nobody is betting on this one.', hint: '' }
        break
      case 'calibrate':
        this.left.set('mark', drawMark)
        this.right.set('listen:calibrate', () => drawListening(false))
        this.texts = { claim: 'Teach it your nod', meta: 'Nod three times now, slowly, like saying yes.', hint: '' }
        break
    }
    void this.writeTexts()
  }

  /** A short message on the details line for a few seconds. */
  flash(message: string) {
    this.note = message
    window.clearTimeout(this.noteTimer)
    this.noteTimer = window.setTimeout(() => {
      this.note = ''
      void this.writeTexts()
    }, 3000)
    void this.writeTexts()
  }

  private written: ScreenText = { claim: '', meta: '', hint: '' }
  private async writeTexts() {
    const next = { ...this.texts, meta: this.note || this.texts.meta }
    const slots = this.style.pictures ? ([[CLAIM, 'claim'], [META, 'meta'], [HINT, 'hint']] as const) : ([[CLAIM, 'claim']] as const)
    for (const [slot, key] of slots) {
      if (next[key] === this.written[key]) continue
      this.written[key] = next[key]
      await this.bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: slot.id, containerName: slot.name, content: next[key] || ' ' }))
    }
  }

  get current(): View | null {
    return this.view
  }
}
