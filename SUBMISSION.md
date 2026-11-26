# Priced In: DoraHacks submission

## Name
Priced In

## One-liner
The world's odds on whatever you hear: Even G2 shows the prediction-market price of a claim the moment someone makes it, in the room or in your Telegram groups.

## Tracks
- Main: 02 · Crypto & DeFi (Polymarket)
- Second: 01 · Messaging & News (Telegram)
- Also entering: Best Telegram integration

## The problem
People make confident predictions all day, in meetings, on podcasts and in group chats: "Bitcoin hits 150k this year", "the Fed won't cut in December". In the moment there is no way to tell a likely call from noise without stopping the conversation, unlocking a phone and searching, so nobody checks, and nobody remembers who said what. Prediction markets already price exactly these questions with real money behind them, but they are never there when the claim is made.

## Who it is for
Anyone who listens to confident claims: investors and traders, journalists and podcast listeners, people in busy crypto or sports group chats, and anyone settling an argument with a friend.

## How it works
1. The G2 microphone streams to a small server, which cuts the audio into sentences and transcribes them (Whisper).
2. A language model picks out claims about the future that a market could settle, and ignores the past, opinions, questions and personal plans.
3. Polymarket's public search returns candidate markets; a second model call judges which one settles the exact claim and whether the claim is the YES or NO side.
4. Only a confident match becomes a card. A wrong card is worse than no card, so it stays quiet when unsure.
5. On the glasses: the claim, the market's odds for it, volume and today's move. Tap (or nod) for a $10 paper bet, hold to share to Telegram, swipe through earlier cards.

Telegram: add the Priced In bot to a group and every prediction someone types gets a reply with the odds, a receipt is kept, and the card reaches your glasses with who said it and where. `/receipts` ranks the group's calls by how the odds moved since, and marks them right or wrong when the market settles. `/price` and `/bets` too.

## Read and write
Reading needs no input at all: the card appears when the claim is made. Writing is one action: a tap, a ring press or a nod for a paper bet, a hold to share.

## Safety
Read-only market data and paper bets only: no wallet, no orders, no user funds, no advice. Audio is never stored. The Telegram bot works only in groups it was added to and explains itself on /start.

## Accuracy
A 50-sentence test (30 predictions, 20 sentences that must get no card) runs through the same pipeline. Result: quiet on 20 of 20 non-predictions, a card on 12 of 30 predictions, and no wrong cards. Most of the 18 silences are claims Polymarket has no market for. Every match and every miss is in eval/ACCURACY.md.

## Tech
TypeScript, Even Hub SDK (from the official ASR template), Node server with WebSocket audio streaming, Groq Whisper and Llama, Polymarket Gamma API, Telegram Bot API. 31 automated tests.

## What existed before Nov 23
The Even Hub SDK, CLI, simulator and ASR template; open-source packages; public APIs. All Priced In code was written during the build week, with help from an AI coding assistant (Claude).

## Feature requests (Even Hub)
1. Document IMU units, axes and orientation so head gestures need no calibration.
2. Stream IMU data in the simulator.
3. Let an app keep listening in the background with a visible indicator.
4. A haptic cue on the R1 ring when a new card arrives.
5. Expose speakerRole in the simulator.

---

# Demo video script (under 3 minutes)

Bright primary colours on the title cards (red, yellow, blue on white). Real voice, not robotic. Screen-record the simulator next to the phone screen and Telegram.

**0:00–0:15 · The hook**
Title card on yellow: "Someone just made a prediction. Is it true?"
Voice: "People make confident calls all day. Bitcoin's hitting 150k. The Fed won't cut. You never know in the moment if it's likely, or noise."

**0:15–0:30 · What it is**
Title card on blue: "Priced In."
Voice: "Priced In puts the world's odds on whatever you hear, right on your Even G2."

**0:30–1:15 · Live demo: speech**
Simulator recording. Say out loud: "Bitcoin is going to hit 150k by the end of the year."
The card appears: MARKET SAYS 7%.
Voice: "Thousands of people with four million dollars on the line say: seven percent. I didn't touch anything."
Tap: "Paper YES $10" confirms on the glasses. Hold: the card lands in Telegram.

**1:15–1:30 · It stays quiet**
Say: "Bitcoin went up four percent yesterday." Nothing appears.
Voice: "Facts about the past, opinions, small talk: it stays quiet. A wrong card is worse than none."

**1:30–2:20 · Telegram**
Telegram group on screen. Friend types: "ETH is going to 10k by the end of 2027."
The bot replies with the odds. On the glasses: "@ada in Crypto Chat … MARKET SAYS 12%".
Type /receipts: the ranked list of calls.
Voice: "Your group's predictions, priced and kept. When the market settles, everyone sees who called it."

**2:20–2:45 · How it's built and proven**
Quick cuts: the pipeline diagram from the README, the accuracy report numbers, "31 tests".
Voice: "Whisper hears it, a model finds the claim, Polymarket prices it, a judge checks the match. And we publish where it gets it wrong."

**2:45–3:00 · Close**
Title card on red: "Priced In. Fact-checking the future, as it's being said."
