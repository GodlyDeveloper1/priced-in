// Renders the phone screen with sample data, without glasses or a server.
// npm run dev, then open http://localhost:5173/preview/
import { mountUi, setHeard, setNodText, setPositions, setSetup, setStatus, showCard } from '../src/ui.ts'

mountUi({ onPaper() {}, onShare() {}, onSay() {}, onCalibrate() {}, onTogglePause() {} })
setStatus('listening')
showCard({
  id: 'c1', claim: 'Bitcoin hits $150k by the end of 2026', question: 'Will Bitcoin reach $150,000 by December 31, 2026?',
  side: 'YES', odds: 0.07, volume: 4_200_000, change24h: -0.02, endDate: '2026-12-31', marketId: '1',
  url: 'https://polymarket.com', confidence: 0.92, at: new Date().toISOString(),
})
setPositions([
  { id: 'a', claim: 'Fed cuts rates in December', question: '', side: 'YES', entry: 0.62, stake: 10, now: 0.71, pnl: 1.45, url: '' },
  { id: 'b', claim: 'No US recession in 2027', question: '', side: 'NO', entry: 0.74, stake: 10, now: 0.7, pnl: -0.54, url: '' },
])
setHeard(['Honestly the Fed is cutting in December.', 'Bitcoin is going to be above 150k by the end of the year.'])
setSetup([], true)
setNodText('Nod to bet: on (learned on the y axis). Teach it again any time.')
