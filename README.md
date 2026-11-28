# Priced In

**The world's odds on whatever you hear, on Even Realities G2.**

Someone says *"Bitcoin is hitting 150k this year"*. A second later, your glasses show what people with money on the line think of it:

```
"Bitcoin hits $150k by the end of
2026"

MARKET SAYS 7%
$4.2M traded, down 2 pts today
tap: paper bet · hold: share
```

No phone, no typing, no searching. Priced In listens for predictions, finds the Polymarket market that settles them, and shows the odds at a glance. Tap (or nod) to place a paper bet. Hold to send the card to a Telegram chat.

**It reads your Telegram groups too.** Add the Priced In bot to a group and every prediction someone types gets the market's odds as a reply, a receipt, and a card on your glasses saying who said it. `/receipts` shows who in the group is calling it right.

Built for **Heads Up: Even Realities Hackathon** (TVM Ventures × Daos Hub), November 2026.
Main track: **02 · Crypto & DeFi** (Polymarket). Second track: **01 · Messaging & News** (Telegram).

## Why glasses

A phone can show odds, but only after you stop the conversation, unlock it and search. Priced In works while you stay in the moment: in a meeting, listening to a podcast, arguing with a friend. Reading takes no effort at all and acting is one tap or one nod.

When it is not sure, it stays quiet. A wrong card is worse than no card, so every match has to clear a confidence bar, and the [accuracy report](eval/ACCURACY.md) publishes the misses: quiet on 20 of 20 non-predictions and 12 of 12 jokes, 10 of 30 predictions carded, no wrong cards.

## Telegram: your group's predictions, priced and kept

Group chats are full of confident calls: *"ETH to 10k by summer"*, *"Arsenal win the league, calling it"*. Nobody remembers who said what, or what the odds were at the time.

```
Ada:  ETH is going to 10k by the end of 2027
Priced In bot (replying to Ada):
      📊 Polymarket gives this 12%
      Will Ethereum reach $10,000 in 2027?
      $2.0M traded, up 1 pts today
      Receipt kept. /receipts to see who called it.
```

At the same moment your glasses show *"@ada in Crypto Chat: Ethereum reaches $10k in 2027 · MARKET SAYS 12%"*, so you can bet on it, or reply, without picking up your phone.

| Command | What it does |
| --- | --- |
| `/receipts` | Every call made in the chat: odds when it was said, odds now, and ✅ or ❌ once the market settles. Ranked so whoever saw it coming before the market did is on top. |
| `/price <sentence>` | Price anything on request. |
| `/bets` | Your paper bets from the glasses, with profit and loss. |

The bot only spends a model call on messages that talk about the future (a quick check skips "lol" and "see you at 5"), replies only when it finds the right market, and never sends anything for small talk.

## Controls

| On the glasses or R1 ring | On a card | On the listening screen |
| --- | --- | --- |
| Tap | Paper bet ($10) on the claim | Listen for 30 seconds (tap again to stop early) |
| Hold | Share the card to Telegram | |
| Swipe down / up | Older / newer card | Older cards |
| Double tap | Exit | Exit |
| Nod | Paper bet (after teaching it your nod once) | |

**Tap to listen is the default.** The microphone is off until you tap, listens for 30 seconds with a countdown on the glasses, then turns itself off. People around you are not being listened to all day. "Keep listening all the time" is an opt-in switch on the phone screen; with it on, tap pauses and resumes instead.

The phone screen shows the latest card, your paper bets with live profit and loss, what was heard, a box to type a sentence, and setup.

## How it works

```
G2 mic ──PCM──▶ app (Even Hub WebView) ──WebSocket──▶ Priced In server
                                                        │
             1. cut audio into sentences (silence)      │
             2. speech to text (Whisper)                │
             3. find claims about the future (LLM)      │
             4. search Polymarket's public API          │
             5. judge: which market settles the claim,  │
                yes or no side, how sure (LLM)          │
             6. show only if sure enough               ◀┘
card ◀───────────────────────────────────────────────────
```

- **Claims, not keywords.** Step 3 ignores the past, opinions, questions and personal plans. "Bitcoin went up yesterday" gets nothing; "Bitcoin will hit 150k" gets a card.
- **The right side of the bet.** "Bitcoin *won't* hit 150k" is the NO side of "Will Bitcoin reach $150,000?", so the card shows the odds of NO.
- **Nod detection learns your nod.** The G2 motion sensor's axes and units are not documented, so instead of guessing, you nod three times once and Priced In learns which axis moves and by how much (`shared/nod.ts`, 7 tests).
- **Money safety.** Read-only market data and paper bets only. No wallet, no real orders, no user funds, no advice: it shows what the market says.

## Run it

You need Node 20+ and two free API keys (Groq works for both speech and the language model).

**Quick start (one command)**

```bash
./start.sh            # server + glasses app + simulator; Ctrl+C stops all three
./start.sh --debug    # same, with the simulator's detailed logs
```

It installs packages the first time. You still need `server/.env` (step 1 below).

**1. Server**

```bash
cd server
npm install
cp .env.example .env     # add STT_API_KEY and LLM_API_KEY (and Telegram, optional)
npm start                # http://localhost:8787
```

**2. Glasses app in the simulator**

```bash
cd app
npm install
cp .env.example .env.local
npm run dev              # terminal 1
npm run simulate         # terminal 2: the Even Hub simulator, using your Mac's microphone
```

Say a prediction out loud, or type one in the phone screen's "Try a sentence" box.

**3. Real G2 glasses**

Use your computer's LAN address instead of localhost: set `VITE_SERVER_URL=http://<your-ip>:8787` in `app/.env.local`, add `http://<your-ip>:8787` and `ws://<your-ip>:8787` to the `network` whitelist in `app/app.json`, then `npx evenhub qr --url http://<your-ip>:5173` and scan it in the Even Realities app (developer mode).

**Telegram bot**

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy its token into `TELEGRAM_BOT_TOKEN`.
2. In @BotFather send `/setprivacy`, pick your bot, choose **Disable**. Without this, bots in groups only see /commands.
3. Add the bot to a group. Restart the server; it logs `Telegram bot @… is listening`.
4. For "hold to share" from the glasses: message your bot, open `https://api.telegram.org/bot<token>/getUpdates`, and copy `chat.id` into `TELEGRAM_CHAT_ID`.

## Accuracy

```bash
cd server && npm run eval
```

Runs 62 sentences through the same pipeline: 30 predictions, 20 sentences that must get no card (past facts, opinions, plans, questions) and 12 jokes and sarcastic lines that must get no card either. It writes `eval/report.md` with how often Priced In stayed quiet, how often it found a market, every market it picked, and the time from sentence to card. Mark the "Right?" column by hand and publish the misses with the result.

## Tests

```bash
cd server && npm test     # 39 tests: sentence cutting, Polymarket parsing, claim-to-card logic, card layout, paper P&L, nod detection, Telegram bot and receipts
cd app && npm run build   # typecheck and build the glasses app
```

## Limits, honestly

- **Nod is untested on real glasses.** The simulator streams the microphone but not motion data, and we had no G2 during the build. The detector is tested on synthetic motion; tap and the ring do everything nod does.
- **Matching can be wrong.** Some predictions have no market, and close-but-different markets exist (a different price, a different year). The judge is told to refuse those, the confidence bar filters the rest, and the eval measures what gets through.
- **It hears everyone nearby while it listens.** That is why the mic is off by default and only listens for 30 seconds after a tap, with a countdown on screen. Audio is sent to your own server for transcription and never stored; only the text of what was heard is kept in memory for context.
- **Sarcasm in the voice is lost in transcription.** Priced In drops claims the words mark as a joke ("yeah right", "and I'm the next pope", "imagine if"), and is told to stay quiet when unsure. A perfectly deadpan joke can still get through; the eval has a joke set to measure it.
- **Telegram bots read groups only with privacy mode off**, and only groups they were added to. Members should know the bot is there; it says what it does on /start.
- **Speech to text needs a network connection**, and a sentence takes a moment to price (see the speed figure in the eval report).

## What existed before Nov 23

Per the hackathon rules: the official Even Hub SDK, CLI, simulator and the `evenhub-templates/asr` scaffold (used as the starting point of `app/`); the `ws` package; Polymarket's public Gamma API; Groq/OpenAI-compatible speech and language model APIs; the Telegram Bot API. Everything in this repository was written during the build week (Nov 25, 2026), with the help of an AI coding assistant (Claude).

## Feature requests for the Even Hub SDK

1. Document the IMU readings: units, axes and orientation, so head gestures need no calibration.
2. Stream IMU data in the simulator (record and replay would be enough).
3. Let an app keep listening while it is in the background, with a visible indicator, so ambient apps do not need to stay open.
4. A short haptic or sound cue on the R1 ring when a new card arrives.
5. Expose the speaker classification (`speakerRole`) in the simulator too.

## Layout

```
app/      Even Hub app: glasses screens, input, nod, phone screen
server/   speech, claim finding, Polymarket search, matching, paper bets, Telegram bot and receipts, eval
shared/   the card type, glasses text layout and nod detector, used by both
eval/     the 50-sentence accuracy set and its report
```
