// Receipts: every prediction made in a Telegram group, with the market's odds
// at the moment it was said. Later, /receipts shows who is calling it right:
// how the odds moved since, and once a market settles, whether the call came true.
// Stored in server/data/calls.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Card } from '../../shared/card.ts';
import { pct } from '../../shared/format.ts';
import type { Market } from './polymarket.ts';

export interface Call {
	chatId: number;
	from: string;
	claim: string;
	question: string;
	marketId: string;
	side: 'YES' | 'NO';
	/** The market's odds for the claim when it was made, 0..1. */
	oddsThen: number;
	url: string;
	at: string;
}

export class CallBook {
	private readonly file: string;
	private calls: Call[];

	constructor(dataDir: string) {
		mkdirSync(dataDir, { recursive: true });
		this.file = path.join(dataDir, 'calls.json');
		this.calls = existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as Call[]) : [];
	}

	record(chatId: number, from: string, card: Card): Call {
		const call: Call = {
			chatId,
			from,
			claim: card.claim,
			question: card.question,
			marketId: card.marketId,
			side: card.side,
			oddsThen: card.odds,
			url: card.url,
			at: card.at,
		};
		this.calls.push(call);
		writeFileSync(this.file, JSON.stringify(this.calls, null, 2));
		return call;
	}

	forChat(chatId: number): Call[] {
		return this.calls.filter((c) => c.chatId === chatId);
	}
}

export type Outcome = 'right' | 'wrong' | 'open';

export interface Scored extends Call {
	/** Current odds for the claim, or null when the market could not be fetched. */
	oddsNow: number | null;
	outcome: Outcome;
}

/** Scores a call against the market as it is now. A settled market prices the winning side at ~1. */
export function score(call: Call, market: Market | null): Scored {
	if (!market) return { ...call, oddsNow: null, outcome: 'open' };
	const oddsNow = call.side === 'YES' ? market.yes : 1 - market.yes;
	const outcome: Outcome = market.closed && oddsNow >= 0.99 ? 'right' : market.closed && oddsNow <= 0.01 ? 'wrong' : 'open';
	return { ...call, oddsNow, outcome };
}

/**
 * Ranks calls: settled right first, then open calls by how much the odds
 * moved their way, then settled wrong. The best caller is whoever saw it coming
 * when the market did not.
 */
export function rank(scored: Scored[]): Scored[] {
	const weight = (s: Scored) =>
		s.outcome === 'right' ? 2 + (1 - s.oddsThen) : s.outcome === 'wrong' ? -2 : (s.oddsNow ?? s.oddsThen) - s.oddsThen;
	return [...scored].sort((a, b) => weight(b) - weight(a));
}

function points(from: number, to: number): string {
	const diff = Math.round((to - from) * 100);
	if (diff === 0) return 'no change';
	return `${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} pts`;
}

export function receiptsText(scored: Scored[], chatTitle: string, limit = 10): string {
	if (!scored.length) {
		return `No predictions recorded in ${chatTitle} yet. When someone says what will happen, I'll price it and keep the receipt.`;
	}
	const lines = rank(scored)
		.slice(0, limit)
		.map((s, i) => {
			const then = `called at ${pct(s.oddsThen)}`;
			const status =
				s.outcome === 'right'
					? '✅ came true'
					: s.outcome === 'wrong'
						? '❌ did not happen'
						: s.oddsNow === null
							? 'market unavailable'
							: `now ${pct(s.oddsNow)} (${points(s.oddsThen, s.oddsNow)})`;
			return `${i + 1}. ${s.from}: "${s.claim}"\n    ${then}, ${status}`;
		});
	const more = scored.length > limit ? `\n…and ${scored.length - limit} more.` : '';
	return `🧾 Receipts for ${chatTitle}\n\n${lines.join('\n')}${more}`;
}
