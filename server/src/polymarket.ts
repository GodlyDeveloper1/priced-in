// Read-only access to Polymarket's public Gamma API. No key or wallet needed.

const GAMMA = 'https://gamma-api.polymarket.com';

export interface Market {
	id: string;
	question: string;
	eventTitle: string;
	/** Event slug, used for the polymarket.com link. */
	slug: string;
	/** Price of YES, 0..1, which is the market's probability that the question resolves YES. */
	yes: number;
	/** Total traded, in dollars. */
	volume: number;
	/** Change in the YES price over 24 hours, -1..1, when Polymarket reports it. */
	change24h: number | null;
	endDate: string | null;
	/** True once trading has stopped; with yes at 1 or 0 the market has settled. */
	closed: boolean;
	/** CLOB token of the YES outcome, used for price history. */
	yesToken?: string;
}

export type FetchFn = typeof fetch;

/** Searches open markets. Returns at most `limit` markets across the matching events. */
export async function searchMarkets(query: string, limit = 10, fetchFn: FetchFn = fetch): Promise<Market[]> {
	const url = new URL(`${GAMMA}/public-search`);
	url.searchParams.set('q', query);
	url.searchParams.set('events_status', 'active');
	url.searchParams.set('keep_closed_markets', '0');
	url.searchParams.set('limit_per_type', '6');
	url.searchParams.set('search_profiles', 'false');
	const res = await fetchFn(url);
	if (!res.ok) throw new Error(`Polymarket search failed: ${res.status}`);
	return rankByQuery(parseSearch(await res.json()), query).slice(0, limit);
}

const STOP = new Set(['the', 'will', 'win', 'and', 'for', 'by', 'in', 'of', 'to', 'a', 'an', 'on', 'be', 'at', 'is', 'this', 'next', 'end']);
const words = (text: string) =>
	text
		.toLowerCase()
		.replace(/[$,]/g, '')
		.split(/[^a-z0-9.]+/)
		.filter((w) => w && !STOP.has(w));

/**
 * Orders markets by how many of the query's words their question contains.
 * Big events list one market per option (32 teams, 39 clubs), and the one the
 * claim is about can be far down the list: without this it gets cut off.
 */
export function rankByQuery(markets: Market[], query: string): Market[] {
	const q = new Set(words(query));
	const score = (m: Market) => {
		const own = new Set(words(m.question));
		let hits = 0;
		for (const w of q) if (own.has(w)) hits++;
		return hits;
	};
	return markets
		.map((m, i) => ({ m, i, s: score(m) }))
		.sort((a, b) => b.s - a.s || a.i - b.i)
		.map((x) => x.m);
}

/** Fetches one market by id, for current prices of paper positions. */
export async function getMarket(id: string, fetchFn: FetchFn = fetch): Promise<Market | null> {
	const res = await fetchFn(`${GAMMA}/markets/${encodeURIComponent(id)}`);
	if (!res.ok) return null;
	const raw = (await res.json()) as Record<string, unknown>;
	const events = Array.isArray(raw.events) ? (raw.events as Record<string, unknown>[]) : [];
	return toMarket(raw, events[0] ?? {});
}

export function parseSearch(body: unknown): Market[] {
	const events = (body as { events?: unknown })?.events;
	if (!Array.isArray(events)) return [];
	const out: Market[] = [];
	for (const event of events as Record<string, unknown>[]) {
		const markets = Array.isArray(event.markets) ? (event.markets as Record<string, unknown>[]) : [];
		for (const raw of markets) {
			if (raw.closed === true || raw.active === false) continue;
			const market = toMarket(raw, event);
			if (market) out.push(market);
		}
	}
	return out;
}

function toMarket(raw: Record<string, unknown>, event: Record<string, unknown>): Market | null {
	const outcomes = stringArray(raw.outcomes);
	const prices = stringArray(raw.outcomePrices).map(Number);
	const yesIndex = outcomes.findIndex((o) => o.toLowerCase() === 'yes');
	// Only binary Yes/No markets: a claim is either right or wrong.
	if (yesIndex < 0 || outcomes.length !== 2 || !Number.isFinite(prices[yesIndex])) return null;
	const question = String(raw.question ?? '').trim();
	if (!question) return null;
	const change = Number(raw.oneDayPriceChange);
	return {
		id: String(raw.id ?? ''),
		question,
		eventTitle: String(event.title ?? question),
		slug: String(event.slug ?? raw.slug ?? ''),
		yes: prices[yesIndex],
		volume: Number(raw.volume ?? raw.volumeNum ?? 0) || 0,
		change24h: Number.isFinite(change) && raw.oneDayPriceChange !== undefined && raw.oneDayPriceChange !== null ? change : null,
		endDate: typeof raw.endDate === 'string' ? raw.endDate : null,
		closed: raw.closed === true,
		yesToken: stringArray(raw.clobTokenIds)[yesIndex] || undefined,
	};
}

/** Gamma sends outcomes and prices as JSON-encoded strings ("[\"Yes\", \"No\"]"), sometimes as arrays. */
function stringArray(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String);
	if (typeof value !== 'string') return [];
	try {
		const parsed = JSON.parse(value);
		return Array.isArray(parsed) ? parsed.map(String) : [];
	} catch {
		return [];
	}
}

export const marketUrl = (m: Market) => `https://polymarket.com/event/${m.slug}`;

/**
 * The YES price over the last 7 days, oldest first, about every 6 hours.
 * Returns [] when Polymarket has no history for the market.
 */
export async function getHistory(m: Market, fetchFn: FetchFn = fetch): Promise<number[]> {
	if (!m.yesToken) return [];
	const url = new URL('https://clob.polymarket.com/prices-history');
	url.searchParams.set('market', m.yesToken);
	url.searchParams.set('interval', '1w');
	url.searchParams.set('fidelity', '360');
	const res = await fetchFn(url);
	if (!res.ok) return [];
	const body = (await res.json()) as { history?: { t?: number; p?: number }[] };
	return (body.history ?? [])
		.filter((h) => Number.isFinite(h.p))
		.sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
		.map((h) => Number(h.p));
}
