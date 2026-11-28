// The core of Priced In: from a sentence someone said to a card with the
// market's odds on it, or to nothing at all.
//
// 1. A language model picks out claims about the future that a prediction
//    market could settle, and writes short search queries for each.
// 2. Polymarket's public search returns candidate markets.
// 3. A second call judges which candidate, if any, settles the claim, and
//    whether the claim bets on YES or NO of that market.
// 4. Below the confidence bar, nothing is shown. A wrong card is worse than none.

import type { ChatFn } from './llm.ts';
import { marketUrl, type Market } from './polymarket.ts';
import type { Card } from '../../shared/card.ts';

export type { Card };

export interface Claim {
	claim: string;
	queries: string[];
}

export type SearchFn = (query: string) => Promise<Market[]>;

const today = () => new Date().toISOString().slice(0, 10);

const EXTRACT_SYSTEM = `You listen to live speech for Priced In, an app that shows prediction-market odds on smart glasses.
Find claims about the FUTURE whose outcome is uncertain today and that a prediction market such as Polymarket could settle: elections, prices, sports results, company and product events, policy, science, weather, awards, geopolitics.
Ignore: statements about the past or present, opinions and tastes, personal plans of the speaker, questions, vague hopes with no event behind them.
Also ignore anything not meant sincerely: sarcasm and irony ("yeah right", "sure, and pigs will fly", "and I'm the next pope", "keep dreaming", "when hell freezes over"), jokes and teasing, absurd exaggeration, and hypotheticals ("imagine if", "if you do X you'll be president"). Ask: would the speaker actually bet that this happens? If not, it is not a claim. A sincere prediction quoted from someone else ("my brother says Bitcoin hits 150k") still counts.
For each claim also say whether the speaker means it: "sincere": true or false. When unsure, use false: showing odds on a joke is worse than missing a real claim.
For each claim write it as one short neutral sentence (under 12 words) and 2 or 3 short search queries (2 to 5 words each) that would find the market, using the key names and numbers.
Write queries in Polymarket's own wording: a price falling is "dip to $X" (e.g. "Bitcoin dip to 60000"), a price rising is "reach $X" or "hit $X", a company listing is "IPO", a person leaving a job is "out as".
Today is {today}. Return JSON: {"claims":[{"claim":"...","queries":["...","..."],"sincere":true}]}. Return {"claims":[]} when there are none. Most sentences have none.`;

const JUDGE_SYSTEM = `You decide whether a prediction market settles a spoken claim, for an app that shows the market's odds next to the claim.
A market matches only if its question resolves on the same event as the claim, with compatible thresholds, dates and subjects. Close but different is NOT a match (a different price level, a different year, a different person or team).
People rarely say a year: a claim with no date means the next occurrence of the event (the next Super Bowl, the current season, the next election, the next Grammys), so match the market for that one.
If it matches, say whether the claim is betting on YES or on NO of the market's question. Example: claim "Bitcoin won't reach 150k this year", market "Will Bitcoin reach $150,000 in 2026?" -> side NO.
Give confidence 0 to 1 that this market settles this exact claim. Today is {today}.
Return JSON: {"match": <candidate number or -1>, "side": "YES" or "NO", "confidence": <0..1>, "reason": "<one short sentence>"}.`;

export async function extractClaims(chat: ChatFn, utterance: string, context: string[] = []): Promise<Claim[]> {
	const prior = context.length ? `Earlier in the conversation:\n${context.join('\n')}\n\n` : '';
	const body = (await chat(EXTRACT_SYSTEM.replace('{today}', today()), `${prior}Just said:\n"${utterance}"`)) as {
		claims?: unknown;
	};
	if (!Array.isArray(body?.claims)) return [];
	return body.claims
		// A claim the model marks as not meant (sarcasm, a joke) is dropped.
		.filter((c: { sincere?: unknown }) => c?.sincere !== false)
		.map((c: { claim?: unknown; queries?: unknown }) => ({
			claim: String(c?.claim ?? '').trim(),
			queries: Array.isArray(c?.queries) ? c.queries.map(String).map((q) => q.trim()).filter(Boolean).slice(0, 3) : [],
		}))
		.filter((c) => c.claim && c.queries.length);
}

export interface Judgement {
	market: Market;
	side: 'YES' | 'NO';
	confidence: number;
	reason: string;
}

export async function judge(chat: ChatFn, claim: string, candidates: Market[]): Promise<Judgement | null> {
	if (!candidates.length) return null;
	const list = candidates
		.map((m, i) => `${i + 1}. ${m.question} (event: ${m.eventTitle}; ends ${m.endDate?.slice(0, 10) ?? 'unknown'})`)
		.join('\n');
	const body = (await chat(
		JUDGE_SYSTEM.replace('{today}', today()),
		`Claim: "${claim}"\n\nCandidate markets:\n${list}`,
	)) as { match?: unknown; side?: unknown; confidence?: unknown; reason?: unknown };
	const index = Number(body?.match) - 1;
	if (!Number.isInteger(index) || index < 0 || index >= candidates.length) return null;
	const confidence = Number(body?.confidence);
	return {
		market: candidates[index],
		side: String(body?.side).toUpperCase() === 'NO' ? 'NO' : 'YES',
		confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
		reason: String(body?.reason ?? ''),
	};
}

/** Runs every query and keeps each market once, in the order found. */
export async function findCandidates(search: SearchFn, queries: string[], max = 15): Promise<Market[]> {
	const seen = new Map<string, Market>();
	const results = await Promise.allSettled(queries.map((q) => search(q)));
	for (const r of results) {
		if (r.status !== 'fulfilled') continue;
		for (const m of r.value) if (!seen.has(m.id)) seen.set(m.id, m);
	}
	return [...seen.values()].slice(0, max);
}

export function toCard(claim: string, j: Judgement): Card {
	const m = j.market;
	return {
		id: `${m.id}-${Date.now().toString(36)}`,
		claim,
		question: m.question,
		side: j.side,
		odds: j.side === 'YES' ? m.yes : 1 - m.yes,
		volume: m.volume,
		change24h: m.change24h === null ? null : j.side === 'YES' ? m.change24h : -m.change24h,
		endDate: m.endDate,
		marketId: m.id,
		url: marketUrl(m),
		confidence: j.confidence,
		at: new Date().toISOString(),
	};
}

export interface PriceOptions {
	chat: ChatFn;
	search: SearchFn;
	minConfidence: number;
	context?: string[];
	/** Optional: the market's YES price history, for the 7-day chart. */
	history?: (m: Market) => Promise<number[]>;
	/** Called for every step, for logs and the eval report. */
	trace?: (step: string, detail: unknown) => void;
	/** Called for a real prediction that no market settles (or none confidently enough). */
	onNoMarket?: (claim: string, closest: string | null) => void;
}

/** From one utterance to zero or more cards. */
export async function price(utterance: string, opts: PriceOptions): Promise<Card[]> {
	const claims = await extractClaims(opts.chat, utterance, opts.context);
	opts.trace?.('claims', claims);
	const cards: Card[] = [];
	for (const c of claims) {
		const candidates = await findCandidates(opts.search, c.queries);
		opts.trace?.('candidates', { claim: c.claim, candidates: candidates.map((m) => m.question) });
		const j = await judge(opts.chat, c.claim, candidates);
		opts.trace?.('judgement', { claim: c.claim, judgement: j && { question: j.market.question, side: j.side, confidence: j.confidence, reason: j.reason } });
		if (!j || j.confidence < opts.minConfidence) opts.onNoMarket?.(c.claim, j ? j.market.question : null);
		if (j && j.confidence >= opts.minConfidence) {
			const card = toCard(c.claim, j);
			const yes = opts.history ? await opts.history(j.market).catch(() => []) : [];
			card.history = j.side === 'YES' ? yes : yes.map((p) => 1 - p);
			cards.push(card);
		}
	}
	return cards;
}
