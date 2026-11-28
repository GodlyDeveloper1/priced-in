// The phone-side screen (the Even Realities app's WebView). The glasses show
// one card at a time; this screen is for setup, sharing and your paper bets.
//
// Design: primary colours only. The one bold element is the odds drawn as a
// fill: a blue band filled with yellow to exactly the market's probability,
// with the number set large across it. Everything around it stays plain.

import type { Card } from '../../shared/card.ts'
import { money, pct, trend } from '../../shared/format.ts'
import type { Position } from './link.ts'

export interface UiHandlers {
  onPaper(card: Card): void
  onShare(card: Card): void
  onSay(text: string): void
  onCalibrate(): void
  onTogglePause(): void
  onAlwaysOn(on: boolean): void
}

let handlers: UiHandlers
let current: Card | null = null
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

export function mountUi(h: UiHandlers) {
  handlers = h
  $('#app').innerHTML = `
    <main>
      <header class="top">
        <h1>Priced In</h1>
        <button id="status" class="status" type="button">Connecting</button>
      </header>

      <section id="latest" class="latest" aria-live="polite">
        <p class="empty">When someone predicts something, the market's odds on it show up here and on your glasses.</p>
      </section>

      <section class="block">
        <h2>Your paper bets</h2>
        <ul id="positions" class="positions"><li class="quiet">Tap the glasses on a card to place a $10 paper bet. No real money moves.</li></ul>
      </section>

      <section class="block">
        <h2>Try a sentence</h2>
        <form id="say" class="say">
          <input id="say-text" type="text" autocomplete="off" placeholder="Bitcoin will hit 150k this year" aria-label="A sentence to price" />
          <button type="submit">Price it</button>
        </form>
      </section>

      <section class="block">
        <h2>Heard</h2>
        <ol id="heard" class="heard"><li class="quiet">Nothing yet.</li></ol>
      </section>

      <section class="block setup">
        <h2>Setup</h2>
        <p id="setup-text" class="quiet">Checking the server…</p>
        <button id="calibrate" type="button" class="ghost">Teach it your nod</button>
        <p id="nod-text" class="quiet">Nod to bet: off. Teach it once, then a nod on a card places the paper bet.</p>
        <label class="toggle"><input id="always" type="checkbox" /> Keep listening all the time</label>
        <p class="quiet">Off by default: the mic turns on only for 30 seconds after you tap the glasses, so the people around you are not listened to all day. No audio is ever stored.</p>
      </section>

      <div id="toast" class="toast" role="status" hidden></div>
    </main>
  `
  injectStyles()

  $('#status').addEventListener('click', () => handlers.onTogglePause())
  $('#calibrate').addEventListener('click', () => handlers.onCalibrate())
  $<HTMLInputElement>('#always').addEventListener('change', (e) => handlers.onAlwaysOn((e.target as HTMLInputElement).checked))
  $<HTMLFormElement>('#say').addEventListener('submit', (e) => {
    e.preventDefault()
    const input = $<HTMLInputElement>('#say-text')
    const text = input.value.trim()
    if (!text) return
    handlers.onSay(text)
    input.value = ''
  })
}

export type Status = 'connecting' | 'listening' | 'paused' | 'offline'

export function setStatus(kind: Status) {
  const el = $('#status')
  el.dataset.kind = kind
  el.textContent = {
    connecting: 'Connecting',
    listening: 'Listening',
    paused: 'Mic off',
    offline: 'Server offline',
  }[kind]
  el.setAttribute('aria-label', kind === 'listening' ? 'Listening. Tap to pause.' : kind === 'paused' ? 'Mic off. Tap to listen.' : el.textContent!)
}

export function showCard(card: Card | null) {
  current = card
  const el = $('#latest')
  if (!card) return
  const odds = Math.round(card.odds * 1000) / 10
  el.innerHTML = `
    ${card.source ? `<p class="from">${escapeHtml(card.source.from)} in ${escapeHtml(card.source.chat)}, on Telegram</p>` : ''}
    <blockquote class="claim">“${escapeHtml(card.claim)}”</blockquote>
    <div class="fill" style="--odds:${odds}%" role="img" aria-label="The market gives this ${pct(card.odds)}">
      <span class="fill-bar"></span>
      <span class="fill-num">${pct(card.odds)}</span>
    </div>
    <p class="market">${escapeHtml(card.question)}</p>
    <p class="quiet">On Polymarket, this claim is the ${card.side === 'YES' ? 'yes' : 'no'} side.</p>
    <p class="quiet">${money(card.volume)} traded, ${trend(card.change24h)}</p>
    <div class="actions">
      <button id="paper" type="button" class="primary">Paper bet $10</button>
      <button id="share" type="button" class="ghost">Share to Telegram</button>
      <a class="link" href="${card.url}" target="_blank" rel="noopener">Open market</a>
    </div>
  `
  $('#paper').addEventListener('click', () => current && handlers.onPaper(current))
  $('#share').addEventListener('click', () => current && handlers.onShare(current))
  el.classList.remove('arrive')
  void el.offsetWidth // restart the one arrival animation
  el.classList.add('arrive')
}

export function setHeard(lines: string[]) {
  const el = $('#heard')
  el.innerHTML = lines.length
    ? lines.slice(-6).reverse().map((l) => `<li>${escapeHtml(l)}</li>`).join('')
    : '<li class="quiet">Nothing yet.</li>'
}

export function setPositions(positions: Position[]) {
  if (!positions.length) return
  $('#positions').innerHTML = positions
    .slice()
    .reverse()
    .map((p) => {
      const pnl = p.pnl === null ? 'price unavailable' : `${p.pnl >= 0 ? '+' : '−'}$${Math.abs(p.pnl).toFixed(2)}`
      const tone = p.pnl === null ? '' : p.pnl >= 0 ? 'up' : 'down'
      return `<li>
        <span class="pos-claim">${escapeHtml(p.claim)}</span>
        <span class="pos-line">${p.side === 'YES' ? 'Yes' : 'No'} at ${Math.round(p.entry * 100)}¢, now ${p.now === null ? '?' : Math.round(p.now * 100) + '¢'}</span>
        <span class="pos-pnl ${tone}">${pnl}</span>
      </li>`
    })
    .join('')
}

export function setSetup(missing: string[], telegram: boolean, bot = telegram) {
  const parts: string[] = []
  if (missing.length) parts.push(`Add ${missing.join(' and ')} to server/.env, then restart the server.`)
  else parts.push('Speech and matching are ready.')
  if (!bot) parts.push('Telegram is off: add your bot token to server/.env.')
  else parts.push(telegram ? 'Your Telegram bot is pricing group chats and sharing is on.' : 'Your Telegram bot is pricing group chats. Add TELEGRAM_CHAT_ID to share cards from the glasses.')
  $('#setup-text').textContent = parts.join(' ')
}

export function setAlwaysOn(on: boolean) {
  $<HTMLInputElement>('#always').checked = on
}

export function setNodText(text: string) {
  $('#nod-text').textContent = text
}

let toastTimer: number | undefined
export function toast(text: string, kind: 'ok' | 'error' = 'ok') {
  const el = $('#toast')
  el.textContent = text
  el.dataset.kind = kind
  el.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (el.hidden = true), 3200)
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function injectStyles() {
  const css = `
    :root {
      --red: #E3120B; --yellow: #FFD60A; --blue: #1A3FFF; --white: #FFFFFF; --black: #000000;
      --heavy: "Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif;
      --plain: "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif;
      color-scheme: light;
    }
    html, body { background: var(--white); color: var(--black); font: 17px/1.5 var(--plain); margin: 0; }
    main { max-width: 560px; margin: 0 auto; padding: 20px 20px 96px; }
    button, input { font: inherit; }
    :focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }

    .top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
    h1 { font: 800 30px/1 var(--heavy); margin: 0; letter-spacing: -0.01em; }
    h2 { font: 700 19px/1.2 var(--plain); margin: 0 0 10px; }

    .status { border: 2px solid var(--black); background: var(--white); border-radius: 999px; padding: 6px 14px; font-weight: 600; }
    .status[data-kind="listening"] { background: var(--yellow); }
    .toggle { display: flex; gap: 10px; align-items: center; margin-top: 18px; font-weight: 700; }
    .toggle input { width: 22px; height: 22px; accent-color: var(--blue); }
    .status[data-kind="paused"] { background: var(--white); }
    .status[data-kind="offline"] { background: var(--red); color: var(--white); border-color: var(--red); }

    .latest { border-top: 6px solid var(--black); padding: 18px 0 8px; margin-bottom: 28px; }
    .empty { font-size: 20px; line-height: 1.4; margin: 0; max-width: 30ch; }
    .claim { font: 700 26px/1.2 var(--plain); margin: 0 0 16px; }
    .from { margin: 0 0 6px; font-weight: 600; color: var(--blue); }

    .fill { position: relative; height: 112px; background: var(--blue); overflow: hidden; }
    .fill-bar { position: absolute; inset: 0 auto 0 0; width: var(--odds); background: var(--yellow); }
    .fill-num { position: absolute; left: 14px; bottom: -6px; font: 800 108px/1 var(--heavy); color: var(--black);
      mix-blend-mode: normal; letter-spacing: -0.03em; }
    .market { font-weight: 600; margin: 12px 0 2px; }

    .actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 14px; }
    .primary { background: var(--red); color: var(--white); border: 0; padding: 12px 18px; font-weight: 700; }
    .ghost { background: var(--white); color: var(--black); border: 2px solid var(--black); padding: 10px 16px; font-weight: 600; }
    .primary:active, .ghost:active { transform: translateY(1px); }
    .link { color: var(--blue); font-weight: 600; }

    .block { margin-bottom: 28px; }
    .quiet { color: #4a4a4a; margin: 0; }
    .positions, .heard { list-style: none; margin: 0; padding: 0; }
    .positions li { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 12px 0; border-bottom: 2px solid var(--black); }
    .positions li.quiet { display: block; border: 0; padding: 0; }
    .pos-claim { font-weight: 600; }
    .pos-line { grid-column: 1; color: #4a4a4a; font-size: 15px; }
    .pos-pnl { grid-row: 1 / span 2; grid-column: 2; align-self: center; font: 800 24px/1 var(--heavy); }
    .pos-pnl.up { color: var(--blue); }
    .pos-pnl.down { color: var(--red); }
    .heard li { padding: 6px 0; border-left: 4px solid var(--yellow); padding-left: 10px; margin-bottom: 6px; }
    .heard li.quiet { border: 0; padding: 0; }

    .say { display: flex; gap: 8px; }
    .say input { flex: 1; min-width: 0; border: 2px solid var(--black); padding: 10px 12px; background: var(--white); }
    .say button { background: var(--blue); color: var(--white); border: 0; padding: 10px 16px; font-weight: 700; }
    .setup .ghost { margin: 12px 0 8px; }

    .toast { position: fixed; left: 16px; right: 16px; bottom: 16px; max-width: 528px; margin: 0 auto;
      background: var(--black); color: var(--white); padding: 14px 16px; font-weight: 600; }
    .toast[data-kind="error"] { background: var(--red); }

    @keyframes fill-in { from { width: 0; } }
    .arrive .fill-bar { animation: fill-in 700ms cubic-bezier(.2,.8,.2,1); }
    @media (prefers-reduced-motion: reduce) { .arrive .fill-bar { animation: none; } }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}
