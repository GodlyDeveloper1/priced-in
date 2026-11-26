// The card shared by the server and the glasses app.

export interface Card {
	id: string;
	/** What was said, cleaned up into one short claim. */
	claim: string;
	question: string;
	/** The side of the market the claim is on. */
	side: 'YES' | 'NO';
	/** The market's probability that the claim comes true, 0..1. */
	odds: number;
	volume: number;
	change24h: number | null;
	endDate: string | null;
	marketId: string;
	url: string;
	confidence: number;
	at: string;
	/** The market's odds for the claim over the last 7 days, oldest first (may be empty). */
	history?: number[];
	/** Set when the claim came from a Telegram chat instead of the glasses' microphone. */
	source?: { kind: 'telegram'; chat: string; from: string };
}
