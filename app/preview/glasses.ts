// Renders the glasses screens without glasses: the same pictures and text,
// tinted green the way G2 shows them. npm run dev, then /preview/glasses.html
import type { Card } from '../../shared/card.ts'
import { cardScreen, listeningScreenText, type ScreenText } from '../../shared/format.ts'
import { drawChart, drawCheck, drawConfirm, drawListening, drawMark, drawNoMarket, drawOdds } from '../src/glass/draw.ts'

const GREEN = (level: number) => `rgb(${Math.round(40 * level)}, ${Math.round(255 * level)}, ${Math.round(70 * level)})`

async function tint(bytes: Uint8Array, x: number): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  c.style.left = `${x}px`
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const d = ctx.getImageData(0, 0, c.width, c.height)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.round((d.data[i] / 255) * 15) / 15 // 16 shades, like the glasses
    d.data[i] = 40 * v
    d.data[i + 1] = 255 * v
    d.data[i + 2] = 70 * v
  }
  ctx.putImageData(d, 0, 0)
  return c
}

async function lens(title: string, left: Uint8Array, right: Uint8Array, t: ScreenText) {
  const h = document.createElement('h2')
  h.textContent = title
  const box = document.createElement('div')
  box.className = 'lens'
  box.append(await tint(left, 0), await tint(right, 288))
  for (const [text, top, level] of [[t.claim, 152, 1], [t.meta, 218, 0.72], [t.hint, 258, 0.5]] as const) {
    const el = document.createElement('div')
    el.className = 't'
    el.style.top = `${top}px`
    el.style.color = GREEN(level)
    el.textContent = text
    box.append(el)
  }
  document.querySelector('#out')!.append(h, box)
}

const card: Card = {
  id: 'c1', claim: 'Ethereum will be above $10,000 by the end of 2027', question: 'Will Ethereum reach $10,000 by December 31, 2027?',
  side: 'YES', odds: 0.12, volume: 2_400_000, change24h: 0.01, endDate: '2027-12-31T00:00:00Z', marketId: '1', url: '', confidence: 0.9,
  at: '', history: [0.18, 0.17, 0.17, 0.16, 0.15, 0.16, 0.14, 0.13, 0.13, 0.12, 0.11, 0.12, 0.13, 0.12, 0.11, 0.12, 0.12, 0.13, 0.12, 0.12, 0.11, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12],
}
const tg: Card = { ...card, id: 'c2', claim: 'Bitcoin will reach $150,000 by end of 2026', odds: 0.01, volume: 2_900_000, endDate: '2026-12-31T00:00:00Z',
  source: { kind: 'telegram', chat: 'Crypto Traders', from: '@ada' }, history: [0.04, 0.035, 0.03, 0.03, 0.025, 0.02, 0.02, 0.015, 0.012, 0.01, 0.01, 0.01] }

await lens('Card from speech', await drawOdds(card), await drawChart(card), cardScreen(card, { index: 0, total: 3 }))
await lens('Card from a Telegram group', await drawOdds(tg), await drawChart(tg), cardScreen(tg, { index: 1, total: 3 }))
await lens('Listening', await drawMark(), await drawListening(false), listeningScreenText(false, 'I think the Fed is cutting rates again in December', 3))
await lens('Paper bet placed', await drawCheck(), await drawConfirm('Paper yes', '$10 at 12%'), { claim: '"Ethereum will be above $10,000 by\nthe end of 2027"', meta: '', hint: '' })
await lens('No market', await drawNoMarket(), await drawConfirm('No market', 'for this yet'), { claim: '"Ethereum will get to $10,000 by the\nend of 2027"', meta: 'Nobody is betting on this one.', hint: '' })
document.body.dataset.ready = '1'
