// Telegram: the Priced In bot.
//
// Add the bot to a group (with privacy mode off in @BotFather, so it can read
// messages). When someone writes a prediction, the bot replies to that message
// with the market's odds, keeps a receipt of the call, and the card appears on
// your glasses with the group and the person who said it.
//
// Commands:
//   /price <sentence>   price anything
//   /receipts           this chat's predictions: odds then, odds now, who was right
//   /bets               your paper bets from the glasses
//   /start, /help       what the bot does
//
// It also shares cards from the glasses to TELEGRAM_CHAT_ID (hold on a card).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Card } from '../../shared/card.ts';
import { money, pct, telegramText, trend } from '../../shared/format.ts';
import type { Valued } from './paper.ts';
import type { Market } from './polymarket.ts';
import { CallBook, receiptsText, score } from './receipts.ts';

export interface TelegramMessage {
	message_id: number;
	text?: string;
	chat: { id: number; type: string; title?: string; first_name?: string };
	from?: { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string };
}

interface Update {
	update_id: number;
	message?: TelegramMessage;
}

export interface BotDeps {
	token: string;
	/** Chat that glasses cards are shared to. */
	shareChatId?: string;
	dataDir: string;
	/** Turns a sentence into cards (the same pipeline the glasses use). */
	price: (text: string) => Promise<Card[]>;
	getMarket: (id: string) => Promise<Market | null>;
	positions: () => Promise<Valued[]>;
	/** Called for every card found in a chat, so it reaches the glasses. */
	onCard: (card: Card) => void;
	fetchFn?: typeof fetch;
	log?: (...parts: unknown[]) => void;
}

/**
 * Cheap check before spending a model call on a chat message: predictions
 * talk about the future. Most chat lines ("lol", "see you at 5") are skipped.
 */
const FUTURE =
	/\b(will|won'?t|gonna|going to|is going|are going|shall|by (the )?(end|start)|by (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|next (year|month|week|season|cycle|election)|this (year|month|season|cycle|quarter)|before|by 20\d\d|in 20[2-9]\d|20[2-9]\d|never|odds|chance|predict|calling it|mark my words|bet)\b/i;

export function looksLikePrediction(text: string): boolean {
	const words = text.trim().split(/\s+/).length;
	return words >= 4 && words <= 80 && !text.trim().startsWith('/') && FUTURE.test(text);
}

export function displayName(from?: TelegramMessage['from']): string {
	if (!from) return 'Someone';
	if (from.username) return `@${from.username}`;
	return [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Someone';
}

export function oddsReply(card: Card): string {
	return [
		`📊 Polymarket gives this ${pct(card.odds)}`,
		card.side === 'YES' ? card.question : `(the NO side of) ${card.question}`,
		`${money(card.volume)} traded, ${trend(card.change24h)}`,
		card.url,
		'Receipt kept. /receipts to see who called it.',
	].join('\n');
}

const HELP = [
	'I price predictions. When someone in this chat says what will happen, I reply with the odds people with real money on the line give it, and keep the receipt.',
	'',
	'/price <sentence>  price anything',
	'/receipts  every call made here: odds then, odds now, who was right',
	'/bets  paper bets placed from the Priced In glasses app',
	'',
	'Odds come from Polymarket. Nothing here is financial advice and no money moves.',
].join('\n');

export class TelegramBot {
	private readonly api: string;
	private readonly fetchFn: typeof fetch;
	private readonly calls: CallBook;
	private readonly offsetFile: string;
	private offset = 0;
	private running = false;
	private botUsername = '';

	constructor(private readonly deps: BotDeps) {
		this.api = `https://api.telegram.org/bot${deps.token}`;
		this.fetchFn = deps.fetchFn ?? fetch;
		this.calls = new CallBook(deps.dataDir);
		mkdirSync(deps.dataDir, { recursive: true });
		this.offsetFile = path.join(deps.dataDir, 'telegram-offset.json');
		if (existsSync(this.offsetFile)) this.offset = Number(JSON.parse(readFileSync(this.offsetFile, 'utf8')).offset) || 0;
	}

	private async call<T>(method: string, body: Record<string, unknown> = {}): Promise<T> {
		const res = await this.fetchFn(`${this.api}/${method}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});
		const json = (await res.json()) as { ok?: boolean; result?: T; description?: string };
		if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description ?? res.status}`);
		return json.result as T;
	}

	async send(chatId: number | string, text: string, replyTo?: number): Promise<number> {
		const sent = await this.call<{ message_id: number }>('sendMessage', {
			chat_id: chatId,
			text,
			link_preview_options: { is_disabled: true },
			...(replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {}),
		});
		return sent.message_id;
	}

	/** Shares a glasses card to the configured chat. */
	async share(card: Card): Promise<number> {
		if (!this.deps.shareChatId) throw new Error('Add TELEGRAM_CHAT_ID to server/.env to share cards');
		return this.send(this.deps.shareChatId, telegramText(card));
	}

	async start(): Promise<void> {
		const me = await this.call<{ username: string }>('getMe');
		this.botUsername = me.username;
		await this.call('setMyCommands', {
			commands: [
				{ command: 'price', description: 'Price a prediction' },
				{ command: 'receipts', description: 'Who called it right in this chat' },
				{ command: 'bets', description: 'Paper bets from the glasses' },
				{ command: 'help', description: 'What Priced In does' },
			],
		}).catch(() => undefined);
		this.deps.log?.(`Telegram bot @${me.username} is listening`);
		this.running = true;
		void this.loop();
	}

	stop() {
		this.running = false;
	}

	private async loop() {
		while (this.running) {
			try {
				const updates = await this.call<Update[]>('getUpdates', {
					offset: this.offset,
					timeout: 50,
					allowed_updates: ['message'],
				});
				for (const u of updates) {
					this.offset = u.update_id + 1;
					writeFileSync(this.offsetFile, JSON.stringify({ offset: this.offset }));
					if (u.message) await this.handle(u.message).catch((err) => this.deps.log?.('telegram:', (err as Error).message));
				}
			} catch (err) {
				this.deps.log?.('telegram polling:', (err as Error).message);
				await new Promise((r) => setTimeout(r, 5000));
			}
		}
	}

	/** Handles one incoming message. Public so tests can drive it directly. */
	async handle(msg: TelegramMessage): Promise<void> {
		const text = msg.text?.trim();
		if (!text || msg.from?.is_bot) return;
		const chatTitle = msg.chat.title ?? (msg.chat.first_name ? `your chat with ${msg.chat.first_name}` : 'this chat');
		const [command, ...rest] = text.split(/\s+/);
		const name = command.startsWith('/') ? command.slice(1).split('@')[0].toLowerCase() : '';
		// In groups, a command addressed to another bot is not ours.
		if (command.includes('@') && this.botUsername && !command.toLowerCase().endsWith(`@${this.botUsername.toLowerCase()}`)) return;

		if (name === 'start' || name === 'help') {
			await this.send(msg.chat.id, HELP);
			return;
		}
		if (name === 'receipts') {
			const scored = await Promise.all(
				this.calls.forChat(msg.chat.id).map(async (c) => score(c, await this.deps.getMarket(c.marketId).catch(() => null))),
			);
			await this.send(msg.chat.id, receiptsText(scored, chatTitle), msg.message_id);
			return;
		}
		if (name === 'bets') {
			const bets = await this.deps.positions();
			const body = bets.length
				? bets
						.slice(-10)
						.map((b) => `${b.side === 'YES' ? 'Yes' : 'No'} on "${b.claim}": in at ${pct(b.entry)}, now ${b.now === null ? '?' : pct(b.now)}${b.pnl === null ? '' : `, ${b.pnl >= 0 ? '+' : '−'}$${Math.abs(b.pnl).toFixed(2)}`}`)
						.join('\n')
				: 'No paper bets yet. Tap the glasses on a card to place one.';
			await this.send(msg.chat.id, `🎯 Paper bets (no real money)\n\n${body}`, msg.message_id);
			return;
		}
		if (name === 'price') {
			const sentence = rest.join(' ');
			if (!sentence) {
				await this.send(msg.chat.id, 'Send it like this: /price Bitcoin hits 150k this year', msg.message_id);
				return;
			}
			const found = await this.priceAndRecord(msg, sentence);
			if (!found) await this.send(msg.chat.id, 'No open market settles that, so no odds. I only answer when I find the right one.', msg.message_id);
			return;
		}
		if (name) return; // other commands
		if (!looksLikePrediction(text)) return;
		await this.priceAndRecord(msg, text);
	}

	private async priceAndRecord(msg: TelegramMessage, text: string): Promise<boolean> {
		const cards = await this.deps.price(text);
		if (!cards.length) return false;
		const from = displayName(msg.from);
		const chat = msg.chat.title ?? displayName(msg.from);
		for (const card of cards) {
			const sourced: Card = { ...card, source: { kind: 'telegram', chat, from } };
			this.calls.record(msg.chat.id, from, sourced);
			await this.send(msg.chat.id, oddsReply(sourced), msg.message_id);
			this.deps.onCard(sourced);
		}
		return true;
	}
}
