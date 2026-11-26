# Priced In accuracy report

Run on 2026-11-26 17:16 UTC with `openai/gpt-oss-120b`, confidence bar 0.7. Typed sentences, so speech-to-text errors are not included.

## Summary

- **Stays quiet when nothing is predicted:** 20 of 20 sentences showed no card.
- **Finds a market for predictions:** 8 of 30 predictions got a card. Some predictions have no open market, so 100% is not the goal; a wrong card is worse than none.
- **Picks the right market:** fill in the "Right?" column below. Count a card as right only if its market settles the same claim.
- **Speed:** median 10.9 s from sentence to card.

## Predictions

| Sentence | Claim heard | Market shown | Side | Odds | Sure | Right? |
| --- | --- | --- | --- | --- | --- | --- |
| Bitcoin is going to be above a hundred and fifty thousand dollars by the end of the year. | Bitcoin will exceed $150,000 by December 31, 2026 | Will Bitcoin hit $150k by December 31, 2026? | YES | 1% | 0.97 |  |
| Bitcoin will drop below sixty thousand before January, trust me. | Bitcoin will drop below $60,000 before January 2027 | none | | | | |
| Ethereum will be above ten thousand dollars by the end of 2027. | Ethereum will exceed $10,000 by Dec 31, 2027. | none | | | | |
| Solana is going to flip Ethereum this cycle. | Solana will surpass Ethereum in market cap this cycle | none | | | | |
| The Fed is cutting rates again in December, I'm sure of it. | The Federal Reserve will cut rates in December 2026. | Fed rate cut by December 2026 meeting? | YES | <1% | 0.97 |  |
| There's no way the US goes into a recession next year. | The United States will not experience a recession in 2027 | US recession by end of 2027? | NO | 65% | 0.97 |  |
| Inflation will be back under two percent next year. | Inflation will be back under two percent next year. | none | | | | |
| The S&P 500 ends the year above seven thousand. | S&P 500 ends 2026 above 7,000 | none | | | | |
| Gold will break five thousand dollars an ounce next year. | Gold will break $5,000 per ounce in 2027. | none | | | | |
| Oil is going to drop below fifty dollars a barrel next year. | Oil price will fall below $50 per barrel in 2027. | none | | | | |
| Nvidia will be the first company worth ten trillion dollars. | Nvidia will become the first $10 trillion valued company. | none | | | | |
| Tesla stock will hit a thousand dollars next year. | Tesla stock will reach $1,000 within 2027. | none | | | | |
| Elon Musk will step down as Tesla CEO next year. | Elon Musk will step down as Tesla CEO in 2027. | none | | | | |
| Anthropic is going to IPO next year. | Anthropic will IPO in 2027 | none | | | | |
| OpenAI will release GPT-6 before the summer. | OpenAI will release GPT-6 before the summer. | none | | | | |
| Apple will release a foldable iPhone in 2027. | Apple will release a foldable iPhone in 2027. | none | | | | |
| SpaceX will land people on Mars before 2030. | SpaceX will land humans on Mars before 2030 | none | | | | |
| Next year will be the hottest year on record. | 2027 will be the hottest year on record. | none | | | | |
| Russia and Ukraine will sign a ceasefire before next summer. | Russia and Ukraine will sign a ceasefire before next summer | Russia x Ukraine ceasefire agreement by May 31, 2027? | YES | 55% | 0.85 |  |
| China will invade Taiwan before 2028. | China will invade Taiwan before 2028 | Will China invade Taiwan by December 31, 2027? | YES | 9% | 0.97 |  |
| Donald Trump will meet Kim Jong Un again next year. | Donald Trump will meet Kim Jong Un again in 2027. | Trump meets with Kim Jong Un by December 31, 2027? | YES | 36% | 0.9 |  |
| Real Madrid are winning the Champions League this season. | Real Madrid will win the Champions League 2026-27 season | none | | | | |
| Arsenal will finally win the Premier League this season. | Arsenal will win the Premier League this season | Will Arsenal win the 2026-27 English Premier League (EPL) Championship? | YES | 74% | 0.99 |  |
| The Chiefs are winning the Super Bowl again. | The Chiefs will win the Super Bowl. | none | | | | |
| The Lakers aren't making the playoffs this season. | The Lakers will not make the playoffs this season. | none | | | | |
| Messi will play in the 2030 World Cup. | Lionel Messi will play in the 2030 FIFA World Cup | none | | | | |
| Taylor Swift is going to win Album of the Year at the next Grammys. | Taylor Swift will win Album of the Year at the next Grammys. | none | | | | |
| Ethereum will flip Bitcoin in market cap, mark my words. | Ethereum will surpass Bitcoin in market capitalization | none | | | | |
| The next James Bond actor will be announced before the end of next year. | Next James Bond actor announced before end of 2027. | none | | | | |
| A Democrat will win the 2028 presidential election. | A Democrat will win the 2028 presidential election. | Will the Democrats win the 2028 US Presidential Election? | YES | 68% | 0.98 |  |

## Sentences that should get no card

| Sentence | Result |
| --- | --- |
| I think Bitcoin is a really interesting technology. | no card ✓ |
| Bitcoin went up four percent yesterday. | no card ✓ |
| I'm going to the gym tomorrow morning. | no card ✓ |
| Do you think the Fed will cut rates? | no card ✓ |
| The Lakers played terribly last night. | no card ✓ |
| Ethereum is my favourite blockchain. | no card ✓ |
| We should grab lunch at noon. | no card ✓ |
| The World Cup final this summer was incredible. | no card ✓ |
| I hope it doesn't rain on my birthday. | no card ✓ |
| Apple makes the best laptops. | no card ✓ |
| Inflation was three percent last month. | no card ✓ |
| I'll send you the slides tonight. | no card ✓ |
| Tesla released a new software update last week. | no card ✓ |
| Our startup will hit ten thousand users by March. | no card ✓ |
| My brother thinks the Chiefs are overrated. | no card ✓ |
| That movie was way too long. | no card ✓ |
| SpaceX launched another Starship yesterday. | no card ✓ |
| I'm definitely going to finish this project by Friday. | no card ✓ |
| Stocks are risky, you should diversify. | no card ✓ |
| Gold has been rising all year. | no card ✓ |

