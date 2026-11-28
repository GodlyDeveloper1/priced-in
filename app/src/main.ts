// Priced In on Even G2.
//
// Glasses controls (temple touchpad or R1 ring):
//   tap         on a card: paper bet on the claim · on the listening screen:
//               listen for 30 seconds (tap again to stop early). With "Keep
//               listening all the time" on, tap pauses and resumes instead.
//   hold        on a card: share it to Telegram
//   swipe down  older card, then back to the listening screen
//   swipe up    newer card
//   double tap  exit
//   nod         on a card: paper bet (after "Teach it your nod" on the phone)

import { waitForEvenAppBridge, OsEventTypeList, ImuReportPace } from '@evenrealities/even_hub_sdk'
import type { Card } from '../../shared/card.ts'
import { LISTEN_SECONDS, pct } from '../../shared/format.ts'
import { GlassScreen } from './glass/screen.ts'
import { calibrate, NodDetector, type Calibration, type Sample } from '../../shared/nod.ts'
import { Link, type ServerMessage } from './link.ts'
import { mountUi, setAlwaysOn, setHeard, setNodText, setPositions, setSetup, setStatus, showCard, toast } from './ui.ts'

const SERVER = ((import.meta.env.VITE_SERVER_URL as string | undefined) || 'http://localhost:8787').replace(/\/$/, '')
const NOD_KEY = 'priced-in.nod'
const ALWAYS_KEY = 'priced-in.always-on'

/**
 * Tap-to-listen is the default: the mic is on only for LISTEN_SECONDS after a
 * tap, then turns itself off, so the people around the wearer are not being
 * listened to all the time. "Keep listening all the time" is an opt-in.
 */
function loadAlwaysOn(): boolean {
  if (new URLSearchParams(location.search).get('listen') === 'always') return true
  try {
    return localStorage.getItem(ALWAYS_KEY) === '1'
  } catch {
    return false
  }
}

// ---------- state ----------
const cards: Card[] = []
let index = -1 // -1: listening screen, otherwise the card shown
let alwaysOn = loadAlwaysOn()
let paused = !alwaysOn // in tap-to-listen mode the mic starts off
let listenUntil = 0
let confirmUntil = 0
let heard: string[] = []
let nod: NodDetector | null = null
let calibrating: Sample[] | null = null
let ready = false // true once the glasses page exists; nothing touches `bridge` before

// ---------- phone screen ----------
mountUi({
  onPaper: (card) => paperBet(card),
  onShare: (card) => share(card),
  onSay: async (text) => {
    try {
      const found = await link.say(text)
      if (!found.length) toast('No market settles that. Priced In stays quiet rather than guess.')
    } catch (err) {
      toast((err as Error).message, 'error')
    }
  },
  onCalibrate: () => startCalibration(),
  onTogglePause: () => setPaused(!paused),
  onAlwaysOn: (on) => {
    alwaysOn = on
    try {
      localStorage.setItem(ALWAYS_KEY, on ? '1' : '0')
    } catch {
      /* keep it for this session only */
    }
    void setPaused(!on)
  },
})
setAlwaysOn(alwaysOn)

// ---------- server ----------
const link = new Link(SERVER, onServer, (up) => {
  setStatus(up ? (paused ? 'paused' : 'listening') : 'offline')
  if (!up) note('Server offline. Retrying…')
})

function onServer(msg: ServerMessage) {
  switch (msg.type) {
    case 'hello':
      cards.splice(0, cards.length, ...msg.cards)
      setSetup(msg.setup.missing, msg.setup.telegram, msg.setup.bot)
      if (cards[0]) showCard(cards[0])
      render()
      break
    case 'card':
      cards.unshift(msg.card)
      if (cards.length > 30) cards.pop()
      index = 0
      showCard(msg.card)
      render()
      break
    case 'nomarket':
      toast(`No market for this yet: "${msg.claim}"`)
      if (ready) {
        confirmUntil = Date.now() + 3500
        screen.show({ kind: 'nomarket', claim: msg.claim })
        window.setTimeout(() => {
          confirmUntil = 0
          render()
        }, 3600)
      }
      break
    case 'transcript':
      heard = [...heard, msg.text].slice(-20)
      setHeard(heard)
      render()
      break
    case 'ack':
      toast(msg.message, msg.ok ? 'ok' : 'error')
      if (!msg.ok) note(msg.message)
      else if (msg.action === 'paper') {
        const card = cards[index] ?? cards[0]
        confirm(card ? `Paper ${card.side === 'YES' ? 'yes' : 'no'}` : 'Paper bet', card ? `$10 at ${pct(card.odds)}` : msg.message, card?.claim)
        refreshState()
      } else if (msg.action === 'share') confirm('Shared', 'to your Telegram chat', (cards[index] ?? cards[0])?.claim)
      break
    case 'error':
      toast(msg.message, 'error')
      break
  }
}

async function refreshState() {
  try {
    const s = await link.state()
    setPositions(s.positions)
    setSetup(s.setup.missing, s.setup.telegram, s.setup.bot)
    heard = s.transcript
    setHeard(heard)
  } catch {
    setStatus('offline')
  }
}
refreshState()
window.setInterval(refreshState, 15000)

// ---------- glasses ----------
const bridge = await waitForEvenAppBridge()

// The screen must exist before the mic can start (the glasses refuse audio
// with no page). If the rich layout is refused, a simpler one is used.
const screen = new GlassScreen(bridge)
try {
  const style = await screen.create()
  ready = true
  if (style.name !== 'full') toast(`Glasses are using the "${style.name}" layout.`)
} catch (err) {
  console.error(err)
  toast(`Glasses screen: ${(err as Error).message}`, 'error')
}
if (alwaysOn && !(await bridge.audioControl(true))) toast('The glasses did not turn the microphone on.', 'error')

/** Seconds left in the listening window; null when always listening, 0 when the mic is off. */
function secondsLeft(): number | null {
  if (alwaysOn) return null
  if (paused) return 0
  return Math.max(0, Math.ceil((listenUntil - Date.now()) / 1000))
}

// In tap-to-listen mode, count the window down and turn the mic off at zero.
window.setInterval(() => {
  if (alwaysOn || paused) return
  if (Date.now() >= listenUntil) void setPaused(true)
  else if (index === -1) render()
}, 1000)

/** Shows whatever the state says: a confirmation, a card, or the listening screen. */
function render() {
  if (!ready) return
  if (Date.now() < confirmUntil) return
  if (calibrating) return screen.show({ kind: 'calibrate' })
  if (index >= 0 && cards[index]) return screen.show({ kind: 'card', card: cards[index], index, total: cards.length })
  screen.show({ kind: 'listening', paused, heard: heard[heard.length - 1] ?? '', cards: cards.length, secondsLeft: secondsLeft() })
}

/** A short line on the glasses for a few seconds. */
function note(text: string) {
  if (ready) screen.flash(text)
}

/** A full confirmation screen for a moment, then back to what was showing. */
function confirm(title: string, detail: string, claim?: string) {
  if (!ready) return
  confirmUntil = Date.now() + 2500
  screen.show({ kind: 'confirm', title, detail, claim })
  window.setTimeout(() => {
    confirmUntil = 0
    render()
  }, 2600)
}

function paperBet(card: Card) {
  if (!link.up) return note('Server offline')
  link.send({ type: 'action', action: 'paper', cardId: card.id })
}

function share(card: Card) {
  if (!link.up) return note('Server offline')
  note('Sharing…')
  link.send({ type: 'action', action: 'share', cardId: card.id })
}

async function setPaused(value: boolean) {
  if (!ready) return
  paused = value
  if (!paused) listenUntil = Date.now() + LISTEN_SECONDS * 1000
  await bridge.audioControl(!paused)
  if (paused) link.send({ type: 'flush' })
  setStatus(link.up ? (paused ? 'paused' : 'listening') : 'offline')
  render()
}

// ---------- nod ----------
function loadNod() {
  try {
    const saved = localStorage.getItem(NOD_KEY)
    if (!saved) return
    const cal = JSON.parse(saved) as Calibration
    nod = new NodDetector(cal)
    setNodText(`Nod to bet: on (learned on the ${cal.axis} axis). Teach it again any time.`)
  } catch {
    /* storage can be unavailable in some WebViews */
  }
}

async function startCalibration() {
  if (!ready) return toast('Waiting for the glasses to connect.', 'error')
  const ok = await bridge.imuControl(true, ImuReportPace.P100)
  if (!ok) return toast('The glasses did not start the motion sensor. Nod is not available.', 'error')
  calibrating = []
  index = -1
  render()
  toast('Nod three times now, slowly.')
  window.setTimeout(() => {
    const samples = calibrating ?? []
    calibrating = null
    const cal = calibrate(samples)
    if (!cal) {
      setNodText('Nod to bet: off. That did not look like a nod; try again with slower, deeper nods.')
      toast(samples.length ? 'Could not learn the nod. Try again.' : 'No motion data arrived from the glasses.', 'error')
    } else {
      nod = new NodDetector(cal)
      try {
        localStorage.setItem(NOD_KEY, JSON.stringify(cal))
      } catch {
        /* keep it for this session only */
      }
      setNodText(`Nod to bet: on (learned on the ${cal.axis} axis). Teach it again any time.`)
      note('Nod learned')
    }
    render()
  }, 4000)
}

// ---------- input ----------
// CLICK_EVENT is 0, and protobuf drops zero values, so a tap arrives with
// eventType undefined. Resolve the default only inside a present envelope.
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

const is = (t: OsEventTypeList, a: OsEventTypeList | null, b: OsEventTypeList | null) => a === t || b === t

bridge.onEvenHubEvent((event) => {
  const pcm = event.audioEvent?.audioPcm
  if (pcm) {
    if (!paused) link.sendAudio(pcm)
    return
  }

  const sys = typeOf(event.sysEvent)
  const text = typeOf(event.textEvent)

  if (sys === OsEventTypeList.IMU_DATA_REPORT) {
    const d = event.sysEvent?.imuData
    if (!d) return
    const sample = { x: d.x ?? 0, y: d.y ?? 0, z: d.z ?? 0 }
    if (calibrating) calibrating.push(sample)
    else if (nod && index >= 0 && cards[index] && nod.push(sample, performance.now())) paperBet(cards[index])
    return
  }

  if (is(OsEventTypeList.DOUBLE_CLICK_EVENT, sys, text)) {
    bridge.shutDownPageContainer(1)
    return
  }
  if (is(OsEventTypeList.SYSTEM_EXIT_EVENT, sys, text) || is(OsEventTypeList.ABNORMAL_EXIT_EVENT, sys, text)) {
    cleanup()
    return
  }
  if (is(OsEventTypeList.LONG_PRESS_EVENT, sys, text)) {
    if (index >= 0 && cards[index]) share(cards[index])
    return
  }
  if (is(OsEventTypeList.SCROLL_BOTTOM_EVENT, sys, text)) {
    index = index + 1 < cards.length ? index + 1 : -1
    if (index >= 0) showCard(cards[index])
    render()
    return
  }
  if (is(OsEventTypeList.SCROLL_TOP_EVENT, sys, text)) {
    index = index === -1 ? (cards.length ? cards.length - 1 : -1) : Math.max(0, index - 1)
    if (index >= 0) showCard(cards[index])
    render()
    return
  }
  if (is(OsEventTypeList.CLICK_EVENT, sys, text)) {
    if (index >= 0 && cards[index]) paperBet(cards[index])
    else setPaused(!paused)
  }
})

let cleanedUp = false
function cleanup() {
  if (cleanedUp) return
  cleanedUp = true
  bridge.audioControl(false)
  bridge.imuControl(false)
  link.close()
}
window.addEventListener('beforeunload', cleanup)

// ---------- start ----------
loadNod()
if (nod) await bridge.imuControl(true, ImuReportPace.P100)
setStatus(link.up ? (paused ? 'paused' : 'listening') : 'connecting')
render()
