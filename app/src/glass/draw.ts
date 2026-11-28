// Pictures for the G2's two image areas (288 x 144 each, 16 shades of green).
//
// Drawn in greyscale on a canvas and sent as PNG; the glasses turn white into
// their brightest green and black into transparent, so black is "nothing"
// and every grey is a dimmer green. Design rules for a see-through display:
// bright only for what matters (the odds, the line), dim greys for scale and
// labels, no filled areas larger than they need to be.

import type { Card } from '../../../shared/card.ts'
import { pct } from '../../../shared/format.ts'

export const IMG_W = 288
export const IMG_H = 144

const BRIGHT = '#ffffff'
const MID = '#9a9a9a'
const DIM = '#555555'
const FAINT = '#2e2e2e'
const HEAVY = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", system-ui, sans-serif'
const PLAIN = '"Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif'

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = IMG_W
  c.height = IMG_H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, IMG_W, IMG_H)
  return [c, ctx]
}

async function png(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob: Blob = await new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image'))), 'image/png'),
  )
  return new Uint8Array(await blob.arrayBuffer())
}

/** Largest font size (down to `min`) at which `text` fits in `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: string, family: string, max: number, min: number, width: number): number {
  for (let size = max; size > min; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`
    if (ctx.measureText(text).width <= width) return size
  }
  ctx.font = `${weight} ${min}px ${family}`
  return min
}

// ---------- the gauge: odds as a swept arc, number set large inside ----------

interface Gauge {
  cx: number
  cy: number
  r: number
  /** Show the number and label inside the arc. */
  number: boolean
}

function drawGaugeOn(ctx: CanvasRenderingContext2D, odds: number, label: string, g: Gauge = { cx: IMG_W / 2, cy: 128, r: 104, number: true }) {
  const { cx, cy, r } = g
  const k = r / 104 // scale for line widths
  const p = Math.min(1, Math.max(0, odds))

  // Scale: faint track, ticks every 10%, brighter at 0, 50 and 100.
  ctx.lineCap = 'butt'
  ctx.strokeStyle = FAINT
  ctx.lineWidth = 12 * k
  ctx.beginPath()
  ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI)
  ctx.stroke()
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + (i / 10) * Math.PI
    const major = i % 5 === 0
    ctx.strokeStyle = major ? MID : DIM
    ctx.lineWidth = Math.max(1, (major ? 2 : 1) * k)
    const inner = r - (major ? 22 : 16) * k
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * (r - 9 * k), cy + Math.sin(a) * (r - 9 * k))
    ctx.lineTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.stroke()
  }

  // The odds: a bright sweep from 0 to p, with a cap so even 1% is visible.
  if (p > 0.004) {
    ctx.strokeStyle = BRIGHT
    ctx.lineWidth = 12 * k
    ctx.beginPath()
    ctx.arc(cx, cy, r, Math.PI, Math.PI + p * Math.PI)
    ctx.stroke()
  }
  const end = Math.PI + p * Math.PI
  ctx.fillStyle = BRIGHT
  ctx.beginPath()
  ctx.arc(cx + Math.cos(end) * r, cy + Math.sin(end) * r, 8 * k, 0, 2 * Math.PI)
  ctx.fill()
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.arc(cx + Math.cos(end) * r, cy + Math.sin(end) * r, 3 * k, 0, 2 * Math.PI)
  ctx.fill()

  if (!g.number) return
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = MID
  ctx.font = `600 13px ${PLAIN}`
  ctx.fillText(label, cx, cy - 66)
  ctx.fillStyle = BRIGHT
  const value = pct(p)
  fit(ctx, value, '800', HEAVY, 60, 34, 2 * (r - 48))
  ctx.fillText(value, cx, cy - 6)
}

export async function drawOdds(card: Card): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  drawGaugeOn(ctx, card.odds, 'market says')
  return png(c)
}

/** An empty gauge: a prediction was heard, but nobody is betting on it. */
export async function drawNoMarket(): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  drawGaugeOn(ctx, 0, 'no market', { cx: IMG_W / 2, cy: 128, r: 104, number: false })
  ctx.textAlign = 'center'
  ctx.fillStyle = MID
  ctx.font = `600 13px ${PLAIN}`
  ctx.fillText('no market', IMG_W / 2, 62)
  ctx.fillStyle = BRIGHT
  ctx.font = `800 56px ${HEAVY}`
  ctx.fillText('—', IMG_W / 2, 120)
  return png(c)
}

// ---------- the 7-day chart ----------

export async function drawChart(card: Card): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  const history = (card.history ?? []).filter((v) => Number.isFinite(v))
  const left = 14
  const right = 214
  const top = 34
  const bottom = 126

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = MID
  ctx.font = `600 13px ${PLAIN}`
  ctx.fillText('last 7 days', left, 20)

  if (history.length < 2) {
    ctx.fillStyle = DIM
    ctx.font = `600 15px ${PLAIN}`
    ctx.textAlign = 'center'
    ctx.fillText('No price history yet', IMG_W / 2, 84)
    return png(c)
  }

  // Scale to the data with some headroom, so small moves are visible,
  // but never zoom in tighter than a 10-point window (it would exaggerate noise).
  let lo = Math.min(...history)
  let hi = Math.max(...history)
  if (hi - lo < 0.1) {
    const mid = (hi + lo) / 2
    lo = mid - 0.05
    hi = mid + 0.05
  }
  lo = Math.max(0, lo - (hi - lo) * 0.1)
  hi = Math.min(1, hi + (hi - lo) * 0.1)
  const x = (i: number) => left + (i / (history.length - 1)) * (right - left)
  const y = (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top)

  // Faint guides at the top and bottom of the range, with their values.
  ctx.strokeStyle = FAINT
  ctx.lineWidth = 1
  ctx.setLineDash([3, 4])
  for (const v of [hi, lo]) {
    ctx.beginPath()
    ctx.moveTo(left, y(v))
    ctx.lineTo(right, y(v))
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.fillStyle = DIM
  ctx.font = `500 11px ${PLAIN}`
  ctx.textAlign = 'right'
  ctx.fillText(pct(hi), right, y(hi) - 4)
  ctx.fillText(pct(lo), right, y(lo) + 13)

  // The line, brightest at the end.
  ctx.strokeStyle = BRIGHT
  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  ctx.beginPath()
  history.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))))
  ctx.stroke()
  const last = history[history.length - 1]
  ctx.fillStyle = BRIGHT
  ctx.beginPath()
  ctx.arc(x(history.length - 1), y(last), 5, 0, 2 * Math.PI)
  ctx.fill()

  // Now, and the change over the week.
  const change = Math.round((last - history[0]) * 100)
  ctx.textAlign = 'left'
  ctx.fillStyle = BRIGHT
  fit(ctx, pct(last), '800', HEAVY, 30, 18, IMG_W - right - 10)
  ctx.fillText(pct(last), right + 8, Math.min(bottom, Math.max(top + 22, y(last) + 10)))
  ctx.textAlign = 'right'
  ctx.fillStyle = MID
  ctx.font = `700 14px ${PLAIN}`
  ctx.fillText(change === 0 ? 'no change' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)} pts`, IMG_W - 10, 20)
  return png(c)
}

// ---------- listening screen ----------

export async function drawMark(): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  // A small gauge as the mark, then the name.
  drawGaugeOn(ctx, 0.62, '', { cx: 64, cy: 104, r: 50, number: false })
  ctx.fillStyle = BRIGHT
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `800 40px ${HEAVY}`
  ctx.fillText('Priced', 132, 62)
  ctx.fillText('In', 132, 102)
  ctx.fillStyle = DIM
  ctx.font = `600 12px ${PLAIN}`
  ctx.fillText('odds on what you hear', 132, 124)
  return png(c)
}

/**
 * The right-hand picture on the listening screen. With `secondsLeft` set
 * (tap-to-listen mode), a ring empties as the listening window runs out.
 */
export async function drawListening(paused: boolean, secondsLeft: number | null = null, total = 30): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  const cx = IMG_W / 2
  if (paused) {
    // A microphone with a line through it.
    ctx.strokeStyle = MID
    ctx.fillStyle = MID
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.roundRect(cx - 14, 22, 28, 50, 14)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, 58, 26, 0, Math.PI)
    ctx.moveTo(cx, 84)
    ctx.lineTo(cx, 98)
    ctx.stroke()
    ctx.strokeStyle = BRIGHT
    ctx.beginPath()
    ctx.moveTo(cx - 34, 20)
    ctx.lineTo(cx + 34, 100)
    ctx.stroke()
  } else if (secondsLeft !== null) {
    const r = 46
    const cy = 60
    ctx.lineWidth = 8
    ctx.strokeStyle = DIM
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, 2 * Math.PI)
    ctx.stroke()
    ctx.strokeStyle = BRIGHT
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.max(0, Math.min(1, secondsLeft / total)))
    ctx.stroke()
    // A small microphone inside the ring; the exact seconds are in the text below.
    ctx.fillStyle = BRIGHT
    ctx.beginPath()
    ctx.roundRect(cx - 8, cy - 22, 16, 28, 8)
    ctx.fill()
    ctx.strokeStyle = BRIGHT
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy - 2, 15, 0, Math.PI)
    ctx.moveTo(cx, cy + 13)
    ctx.lineTo(cx, cy + 21)
    ctx.stroke()
  } else {
    // A still sound-level shape: bars rising and falling like a voice.
    const bars = [10, 22, 38, 54, 40, 28, 46, 30, 18, 10]
    const w = 8
    const gap = 6
    const start = cx - (bars.length * (w + gap) - gap) / 2
    bars.forEach((h, i) => {
      ctx.fillStyle = i % 3 === 1 ? MID : BRIGHT
      ctx.fillRect(start + i * (w + gap), 62 - h / 2, w, h)
    })
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = paused ? MID : BRIGHT
  ctx.font = `700 18px ${PLAIN}`
  ctx.fillText(paused ? 'Mic off' : 'Listening', cx, 132)
  return png(c)
}

// ---------- confirmation ----------

export async function drawCheck(): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  const cx = IMG_W / 2
  const cy = IMG_H / 2
  ctx.strokeStyle = BRIGHT
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(cx, cy, 52, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.lineWidth = 10
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - 24, cy + 2)
  ctx.lineTo(cx - 6, cy + 20)
  ctx.lineTo(cx + 26, cy - 16)
  ctx.stroke()
  return png(c)
}

export async function drawConfirm(title: string, detail: string): Promise<Uint8Array> {
  const [c, ctx] = canvas()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = BRIGHT
  fit(ctx, title, '800', HEAVY, 44, 24, IMG_W - 24)
  ctx.fillText(title, 12, 74)
  ctx.fillStyle = MID
  fit(ctx, detail, '600', PLAIN, 20, 12, IMG_W - 24)
  ctx.fillText(detail, 12, 108)
  return png(c)
}
