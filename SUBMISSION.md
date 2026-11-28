# Priced In: DoraHacks submission

## Name
Priced In

## One-liner
The tool every Polymarket user needs. Polymarket in your line of sight: the moment anyone makes a prediction, in the room or in your Telegram group, Even G2 shows you what the market says it's worth.

## Tracks
- Main: 02 · Crypto & DeFi (Polymarket)
- Second: 01 · Messaging & News (Telegram)
- Also entering: Best Telegram integration

## Demo
Video: https://youtu.be/2tVU4SyS8T8?si=e5OlQ-laSpo1GJQ6
Code: https://github.com/GodlyDeveloper1/priced-in

## The pitch
If you trade on Polymarket, you already think in odds. Someone says "Bitcoin's hitting 150k this year" and your first thought is *what's it trading at?* Right now, answering that means breaking eye contact, unlocking your phone, opening the app and searching, so most of the time you don't. The edge is in the conversation, and the market is in your pocket.

Priced In closes that gap. It listens for predictions, finds the Polymarket market that settles them, works out which side the speaker took, and puts the price in front of your eyes before they've finished their sentence. One tap to listen. No searching, no phone.

It turns every conversation into a market feed:
- **At dinner, on a podcast, in a meeting:** hear a call, see the odds, the 7-day trend and the volume behind it.
- **In your Telegram groups:** the Priced In bot replies to every prediction with its price, keeps a receipt, and `/receipts` ranks who's actually been right. Your loudest friend finally has a track record.
- **When you agree (or don't):** tap or nod for a paper bet on that side, or hold to share the card to your group. One gesture from hearing a take to having a position on it.

This is the tool every Polymarket user wants, because it solves two problems they all have: noticing the markets that matter to the people around them, and keeping score of the calls they hear. Priced In does both with a single tap.

## Who it's for
Polymarket traders first: people who want to know the price of every bold claim they hear, and who live in crypto, sports and politics group chats where those claims fly all day. Then everyone who's ever said "I bet you're wrong": journalists, podcast listeners, fantasy-league rivals, and any group chat that needs a referee.

## Everything Polymarket prices
Not just crypto. In testing it priced the Fed, recessions, a China–Taiwan invasion, a Trump–Kim meeting, the 2028 election, the Premier League, the Champions League, the Super Bowl, the NBA playoffs and the Grammys. If Polymarket has a market for it, Priced In can hear it.

## How it works
1. After a tap, the G2 microphone streams for 30 seconds to a small server that cuts speech into sentences and transcribes them (Whisper).
2. A language model picks out claims about the future that a market could settle. It ignores the past, opinions, questions and personal plans, and drops sarcasm and jokes.
3. Polymarket's public search returns candidate markets, ranked by how well they fit the claim. A second model call judges which one settles the exact claim and whether the speaker is on YES or NO.
4. Only a confident match becomes a card. When nothing matches, the glasses say "No market for this yet." When nobody's predicting, they stay quiet.
5. On the glasses: a gauge with the odds, a 7-day price chart, volume, end date and who made the call. Tap or nod for a $10 paper bet, hold to share to Telegram, swipe through earlier cards.

## Telegram, built in from day one
Add @pricedinbot to a group. Every prediction someone types gets a reply with the market's odds and the exact market it matched, a receipt is saved, and the card reaches your glasses showing who said it and in which chat. `/receipts` ranks the group's calls by how the odds have moved since they were made, and marks them right or wrong when the market settles. `/price <anything>` prices any sentence on demand, and `/bets` lists paper bets placed from the glasses.

## Proof it works
We ran 62 sentences through the same pipeline the glasses use: 30 predictions, 20 sentences that must get no card (past facts, opinions, plans, questions), and 12 jokes and sarcastic lines that sound like predictions.
- **20 of 20** non-predictions left alone.
- **12 of 12** jokes and sarcasm left alone.
- **10 of 30** predictions priced.
- **0** wrong cards.

Most of the 20 silences are claims Polymarket simply has no market for (Messi at the 2030 World Cup, an Anthropic IPO). We publish every match and every miss in `eval/ACCURACY.md`, because a trader should be able to trust the number in front of their eyes.

## Read and write
Reading is one tap: tap to listen for 30 seconds, and the card appears the moment a claim is made. Writing is one gesture: a tap, a ring press or a nod for a paper bet, a hold to share.

## Safety
Read-only market data and paper bets only: no wallet, no orders, no user funds, no advice. The microphone is off by default and listens only for 30 seconds after a tap. Audio is never stored. The Telegram bot only works in groups it has been added to, and explains itself on /start.

## Real-world questions, answered in the build
Four real-life moments worth designing for, and what Priced In now does about each.

**"Sarcasm or a joke that sounds like a prediction."** The claim step now asks of every sentence: would the speaker actually bet on this? Sarcasm, teasing, absurd exaggeration and hypotheticals ("yeah right", "and I'm the next pope", "imagine if") are dropped, and when unsure it stays quiet, because odds on a joke are worse than a missed claim. We added 12 joking and sarcastic sentences to the public test set, like "My cat is definitely winning the next election": **all 12 stayed quiet**, and real predictions still get through. Tone of voice is lost in transcription, so a perfectly deadpan joke can still slip through; we say so.

**"The people around you, who didn't agree to be listened to."** The microphone is now off by default. One tap listens for 30 seconds, with a countdown ring on the glasses, then the mic turns itself off and the screen says "Mic off". Always-on listening is an opt-in switch on the phone. Audio is never stored; only the text of what was heard is kept briefly for context. In Telegram, everyone in the group can see the bot and what it does.

**"Places where Polymarket isn't available."** Priced In never trades on Polymarket. It reads the public prices Polymarket publishes, and every bet is paper. Next, a market-source setting so people where Polymarket isn't an option can use another source, such as Kalshi or the play-money Manifold.

**"Who would use it every day, and pay for it."** Every day: prediction-market and sports traders, podcast and stream hosts (odds on what guests claim, live), and group chats that run on predictions. Paying: free for one person; a group plan for receipts, season leaderboards and stats; and a creator plan for hosts who want odds on screen during a show.

## Tech
TypeScript, Even Hub SDK (from the official ASR template), Node server with WebSocket audio streaming, Groq Whisper and gpt-oss-120b, Polymarket Gamma and CLOB price-history APIs, Telegram Bot API. Head-nod detection from the G2 IMU with per-user calibration. 39 automated tests.

## What's next
- Real trades from the glasses through a Polymarket wallet, with a confirm gesture.
- Range claims ("S&P above 7,000") priced by adding up Polymarket's price-band markets.
- Alerts when a market you heard about moves sharply.
- Group leaderboards across seasons, so your chat's best caller gets bragging rights.

## What existed before Nov 23
The Even Hub SDK, CLI, simulator and ASR template; open-source packages; public APIs. All Priced In code was written during the build week, with help from an AI coding assistant (Claude).

## Feature requests (Even Hub)
1. Document IMU units, axes and orientation so head gestures need no calibration.
2. Stream IMU data in the simulator.
3. Let an app keep listening in the background with a visible indicator.
4. A haptic cue on the R1 ring when a new card arrives.
5. Expose speakerRole in the simulator.
