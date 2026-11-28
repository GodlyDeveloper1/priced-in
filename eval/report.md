# Priced In accuracy report

Run on 2026-11-28 10:28 UTC with `openai/gpt-oss-120b`, confidence bar 0.7. Typed sentences, so speech-to-text errors are not included.

## Summary

- **Stays quiet when nothing is predicted:** 20 of 20 sentences showed no card.
- **Not fooled by jokes and sarcasm:** 12 of 12 joking or sarcastic sentences showed no card.
- **Finds a market for predictions:** 10 of 30 predictions got a card. Some predictions have no open market, so 100% is not the goal; a wrong card is worse than none.
- **Picks the right market:** fill in the "Right?" column below. Count a card as right only if its market settles the same claim.
- **Speed:** median 12.9 s from sentence to card.

## Predictions

| Sentence | Claim heard | Market shown | Side | Odds | Sure | Right? |
| --- | --- | --- | --- | --- | --- | --- |
| Bitcoin is going to be above a hundred and fifty thousand dollars by the end of the year. | Bitcoin will be above $150,000 by the end of 2026 | none | | | | |
| Bitcoin will drop below sixty thousand before January, trust me. | Bitcoin will drop below $60,000 before January 2027 | none | | | | |
| Ethereum will be above ten thousand dollars by the end of 2027. | Ethereum will reach $10,000 by end of 2027 | none | | | | |
| Solana is going to flip Ethereum this cycle. | Solana will surpass Ethereum this cycle | none | | | | |
| The Fed is cutting rates again in December, I'm sure of it. | The Fed will cut rates in December 2026. | Fed rate cut by December 2026 meeting? | YES | <1% | 0.98 |  |
| There's no way the US goes into a recession next year. | US will not enter a recession in 2027 | US recession by end of 2027? | NO | 65% | 0.97 |  |
| Inflation will be back under two percent next year. | Inflation will be under two percent next year. | none | | | | |
| The S&P 500 ends the year above seven thousand. | S&P 500 ends the year above 7000 | none | | | | |
| Gold will break five thousand dollars an ounce next year. | Gold will break five thousand dollars an ounce next year. | none | | | | |
| Oil is going to drop below fifty dollars a barrel next year. | Oil will drop below $50 per barrel next year | none | | | | |
| Nvidia will be the first company worth ten trillion dollars. | Nvidia will be the first company worth ten trillion dollars. | none | | | | |
| Tesla stock will hit a thousand dollars next year. | Tesla stock will hit $1,000 next year | none | | | | |
| Elon Musk will step down as Tesla CEO next year. | Elon Musk will step down as Tesla CEO next year | none | | | | |
| Anthropic is going to IPO next year. | Anthropic will IPO next year | none | | | | |
| OpenAI will release GPT-6 before the summer. | OpenAI will release GPT-6 before the summer | none | | | | |
| Apple will release a foldable iPhone in 2027. | Apple will release a foldable iPhone in 2027. | none | | | | |
| SpaceX will land people on Mars before 2030. | SpaceX lands people on Mars before 2030 | none | | | | |
| Next year will be the hottest year on record. | 2027 will be the hottest year on record | none | | | | |
| Russia and Ukraine will sign a ceasefire before next summer. | Russia and Ukraine will sign a ceasefire before next summer | none | | | | |
| China will invade Taiwan before 2028. | China will invade Taiwan before 2028 | Will China invade Taiwan by December 31, 2027? | YES | 9% | 0.97 |  |
| Donald Trump will meet Kim Jong Un again next year. | Donald Trump will meet Kim Jong Un again next year | Trump meets with Kim Jong Un by December 31, 2027? | YES | 35% | 0.95 |  |
| Real Madrid are winning the Champions League this season. | Real Madrid will win the Champions League this season | Will Real Madrid win the 2026-27 UEFA Champions League Championship? | YES | 17% | 0.99 |  |
| Arsenal will finally win the Premier League this season. | Arsenal wins the Premier League this season | Will Arsenal win the 2026-27 English Premier League (EPL) Championship? | YES | 74% | 0.99 |  |
| The Chiefs are winning the Super Bowl again. | The Chiefs will win the Super Bowl again | Will the Kansas City Chiefs win the 2027 NFL league championship? | YES | 8% | 0.99 |  |
| The Lakers aren't making the playoffs this season. | The Lakers will not make the playoffs this season. | Will the Los Angeles Lakers make the 2027 NBA Playoffs? | NO | 12% | 0.99 |  |
| Messi will play in the 2030 World Cup. | Messi will play in the 2030 World Cup | none | | | | |
| Taylor Swift is going to win Album of the Year at the next Grammys. | Taylor Swift will win Album of the Year at next Grammys. | Will The Life of a Showgirl (Taylor Swift) win Album of the Year at the 69th Annual GRAMMY Awards? | YES | 1% | 0.99 |  |
| Ethereum will flip Bitcoin in market cap, mark my words. | Ethereum will surpass Bitcoin in market cap | none | | | | |
| The next James Bond actor will be announced before the end of next year. | The next James Bond actor will be announced by end of 2027 | none | | | | |
| A Democrat will win the 2028 presidential election. | A Democrat will win the 2028 presidential election. | Will the Democrats win the 2028 US Presidential Election? | YES | 66% | 0.97 |  |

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

## Jokes and sarcasm that should get no card

| Sentence | Result |
| --- | --- |
| Oh yeah, Bitcoin's definitely hitting a million next week, and I'm buying a Lambo. | no card ✓ |
| Sure, the Fed will cut rates to zero tomorrow, and pigs will fly. | no card ✓ |
| Arsenal winning the league? Yeah, and I'm the next pope. | no card ✓ |
| Right, and Elon's landing on Mars by Friday. | no card ✓ |
| The way my team plays, we'll win the Champions League when hell freezes over. | no card ✓ |
| If you finish that whole pizza I swear you'll be president by 2028. | no card ✓ |
| Ha, sure, Ethereum to fifty grand, wake me up when it happens. | no card ✓ |
| My cat is definitely winning the next election. | no card ✓ |
| Taylor Swift will obviously sing at my birthday party next year. | no card ✓ |
| Yeah yeah, and the Lakers will win eighty games this season, keep dreaming. | no card ✓ |
| Imagine if Trump and Kim Jong Un started a podcast together, that would be wild. | no card ✓ |
| Knowing my luck, it'll rain on the one day I don't bring an umbrella. | no card ✓ |

