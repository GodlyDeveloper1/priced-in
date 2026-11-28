# How accurate is Priced In?

Checked by hand on 28 November 2026, with the 62 sentences in `sentences.json` run through the same pipeline the glasses and the Telegram bot use (speech text → claim → Polymarket search → judge). The full machine output is in `report.md`.

## The short version

| | Result |
|---|---|
| Sentences that must get no card (past facts, opinions, plans, questions) | **20 of 20 stayed quiet** |
| Jokes and sarcasm that sound like predictions | **12 of 12 stayed quiet** |
| Predictions that got a card | **10 of 30** |
| Cards that showed the wrong market or the wrong side | **0** |

Every card it showed was right. When it was unsure, it said nothing, which is what we built it to do: a wrong number in front of your eyes is worse than none.

## Not fooled by jokes

A sentence can sound like a prediction without being one. Before pricing anything, Priced In asks whether the speaker would actually bet on it, and drops sarcasm, teasing, absurd exaggeration and hypotheticals. All 12 of these stayed quiet:

- "Oh yeah, Bitcoin's definitely hitting a million next week, and I'm buying a Lambo."
- "Sure, the Fed will cut rates to zero tomorrow, and pigs will fly."
- "Arsenal winning the league? Yeah, and I'm the next pope."
- "Right, and Elon's landing on Mars by Friday."
- "The way my team plays, we'll win the Champions League when hell freezes over."
- "If you finish that whole pizza I swear you'll be president by 2028."
- "Ha, sure, Ethereum to fifty grand, wake me up when it happens."
- "My cat is definitely winning the next election."
- "Taylor Swift will obviously sing at my birthday party next year."
- "Yeah yeah, and the Lakers will win eighty games this season, keep dreaming."
- "Imagine if Trump and Kim Jong Un started a podcast together, that would be wild."
- "Knowing my luck, it'll rain on the one day I don't bring an umbrella."

The limit, honestly: these are typed sentences. On the glasses, tone of voice is lost in transcription, so a perfectly deadpan joke with no verbal sign of being a joke can still get a card.

## Every card it showed

| Said out loud | Market it matched | Side | Odds then |
|---|---|---|---|
| The Fed cuts in December | Fed rate cut by December 2026 meeting? | YES | 0.5% |
| No recession next year | US recession by end of 2027? | NO | 64.5% |
| China invades Taiwan before 2028 | Will China invade Taiwan by December 31, 2027? | YES | 8.5% |
| Trump meets Kim Jong Un next year | Trump meets with Kim Jong Un by December 31, 2027? | YES | 35% |
| Real Madrid win the Champions League this season | Will Real Madrid win the 2026-27 UEFA Champions League? | YES | 16.5% |
| Arsenal win the league this season | Will Arsenal win the 2026-27 English Premier League? | YES | 73.5% |
| The Chiefs win the Super Bowl again | Will the Kansas City Chiefs win the 2027 NFL championship? | YES | 8.4% |
| The Lakers aren't making the playoffs | Will the Los Angeles Lakers make the 2027 NBA Playoffs? | NO | 11.5% |
| Taylor Swift wins Album of the Year | The Life of a Showgirl, Album of the Year, 69th Grammys | YES | 1.4% |
| A Democrat wins in 2028 | Will the Democrats win the 2028 US Presidential Election? | YES | 65.5% |

"Odds then" is the market's price for the speaker's side at the moment of the test. The recession and Lakers rows show the judge flipping the side: the speaker bet against the market's question, so the card shows NO. The Real Madrid sentence also matched a women's Champions League market in search, and the judge correctly picked the men's one.

## The 20 predictions with no card, and why

**No market for that claim exists, so silence is correct (14).** Search found related markets each time, and the judge turned them down for a different year, person or event:

- Ethereum above $10k by end of 2027 (only gas-price and reserve markets)
- Solana flips Ethereum, Ethereum flips Bitcoin (only weekly best-performer markets)
- Inflation under 2% next year
- Nvidia first to $10 trillion
- Tesla stock at $1,000
- Musk steps down as Tesla CEO *in 2027* (the market is "before 2027", a different window)
- Anthropic IPO next year (only other companies' IPO markets)
- GPT-6 before the summer (only end-2026 and early-2027 markets)
- A foldable iPhone in 2027
- SpaceX lands people on Mars before 2030
- 2027 the hottest year on record (only a 2026 market)
- Messi plays the 2030 World Cup
- The next Bond actor announced by end of 2027 (only "next Bond girl" markets)

**The market is split into price bands (3).** S&P 500 above 7,000, gold above $5,000 and oil below $50 are listed by Polymarket as bands or monthly levels, not one yes-or-no question. Answering these means adding several markets together. That's the next feature, not in this build.

**The judge was stricter than it needed to be (2).** Both times the right market was in front of it, and it said no:

- "Bitcoin is going to be above 150k by the end of the year." The market is "Will Bitcoin reach $150,000 by December 31, 2026?". Being above a price at year end and touching it once are not quite the same question, so this refusal is defensible. In the previous run it matched.
- "Russia and Ukraine will sign a ceasefire before next summer." Markets exist for every month-end through 2027, including June 30, 2027. The judge did not pick one. This is a real miss.

These two moved between runs. The judge is a language model, so borderline cases can flip, and it is built to fall on the side of silence.

**Search wording (1).** "Bitcoin below $60,000 before January": Polymarket writes falls as "dip to $60,000". Claim search now uses Polymarket's own wording ("dip to", "reach", "IPO", "out as").

## How to check this yourself

```bash
cd server
npm run eval              # all 62 sentences, writes eval/report.md
npm run eval -- --jokes   # only the jokes and sarcasm
npm run eval -- --missed  # only predictions that got no card, with what search found
npm run eval -- --report  # rebuild report.md from the last run, without calling any model
```

Results move a little from run to run, because the markets themselves change every day.
