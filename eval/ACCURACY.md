# How accurate is Priced In?

Checked by hand on 26 November 2026, with the 50 sentences in `sentences.json` run through the same pipeline the glasses use (speech text → claim → Polymarket search → judge). The full machine output is in `report.md`.

## The short version

| | Result |
|---|---|
| Sentences that must get no card (past facts, opinions, plans, questions) | **20 of 20 stayed quiet** |
| Predictions that got a card | **12 of 30** |
| Cards that showed the wrong market or the wrong side | **0** |

Every card it showed was right. When it was unsure, it said nothing, which is what we built it to do: a wrong number in front of your eyes is worse than none.

## Every card it showed

| Said out loud | Market it matched (exact titles in report.md) | Side |
|---|---|---|
| Bitcoin hits 150k this year | Will Bitcoin reach $150,000 in 2026? | YES |
| The Fed cuts in December | Fed rate cut at the December meeting | YES |
| No recession next year | US recession in 2027? | NO |
| Russia and Ukraine sign a ceasefire | Russia x Ukraine ceasefire | YES |
| China invades Taiwan | China invades Taiwan | YES |
| Trump meets Kim Jong Un | Trump meets Kim Jong Un | YES |
| Arsenal win the league | Will Arsenal win the Premier League? | YES |
| Democrats win in 2028 | 2028 presidential election, Democratic party | YES |
| Real Madrid win the Champions League this season | Will Real Madrid win the 2026-27 UEFA Champions League? | YES |
| The Chiefs win the Super Bowl again | Will the Kansas City Chiefs win the 2027 NFL championship? | YES |
| The Lakers aren't making the playoffs | Will the Los Angeles Lakers make the 2027 NBA Playoffs? | NO |
| Taylor Swift wins Album of the Year | The Life of a Showgirl, Album of the Year, 69th Grammys | YES |

The Real Madrid sentence also matched a women's Champions League market in search, and the judge correctly picked the men's one. The Lakers sentence shows the judge flipping the side: the speaker bet against the market's question, so the card shows NO.

## The 18 predictions with no card, and why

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

**Search wording (1).** "Bitcoin below $60,000 before January": Polymarket writes falls as "dip to $60,000", and we searched for "drop below". Claim search now uses Polymarket's own wording ("dip to", "reach", "IPO", "out as").

**Fixed during testing.** The first run missed the Chiefs, Lakers and Real Madrid because big events have one market per team and the right one was cut off before the judge saw it. Ranking search results by the words in the claim fixed all three.

## How to check this yourself

```bash
cd server
npm run eval              # all 50 sentences, writes eval/report.md
npm run eval -- --missed  # only predictions that got no card, with what search found
```

Results move a little from run to run, because the markets themselves change every day.
