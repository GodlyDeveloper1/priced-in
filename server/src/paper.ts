// Paper positions: what a nod or tap "bets", with no real money involved.
// Stored in server/data/paper.json so they survive restarts.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Card } from '../../shared/card.ts';
import type { Market } from './polymarket.ts';

export interface Position {
	id: string;
	marketId: string;
	claim: string;
	question: string;
	side: 'YES' | 'NO';
	/** Price paid per share for the chosen side, 0..1. */
	entry: number;
	/** Paper dollars staked. */
	stake: number;
	url: string;
	at: string;
}

export interface Valued extends Position {
	/** Current price of the chosen side, or null when the market could not be fetched. */
	now: number | null;
	value: number | null;
	pnl: number | null;
}

export class PaperBook {
	private readonly file: string;
	private positions: Position[];

	constructor(dataDir: string) {
		mkdirSync(dataDir, { recursive: true });
		this.file = path.join(dataDir, 'paper.json');
		this.positions = existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as Position[]) : [];
	}

	all(): Position[] {
		return [...this.positions];
	}

	open(card: Card, stake: number): Position {
		const position: Position = {
			id: `p-${Date.now().toString(36)}`,
			marketId: card.marketId,
			claim: card.claim,
			question: card.question,
			side: card.side,
			entry: card.odds,
			stake,
			url: card.url,
			at: new Date().toISOString(),
		};
		this.positions.push(position);
		writeFileSync(this.file, JSON.stringify(this.positions, null, 2));
		return position;
	}
}

/** Values a position at the market's current price. Shares = stake / entry price. */
export function value(p: Position, market: Market | null): Valued {
	if (!market || p.entry <= 0) return { ...p, now: null, value: null, pnl: null };
	const now = p.side === 'YES' ? market.yes : 1 - market.yes;
	const worth = (p.stake / p.entry) * now;
	return { ...p, now, value: round(worth), pnl: round(worth - p.stake) };
}

const round = (n: number) => Math.round(n * 100) / 100;
