import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Card } from '../../shared/card.ts';
import { cardScreen, glassesCard, LINE, listeningScreenText } from '../../shared/format.ts';
import type { Market } from '../src/polymarket.ts';
import { rank, receiptsText, score, type Call } from '../src/receipts.ts';
import { displayName, looksLikePrediction, TelegramBot, type TelegramMessage } from '../src/telegram.ts';

const card: Card = {
	id: 'c1',
	claim: 'Ethereum reaches $10k in 2027',
	question: 'Will Ethereum reach $10,000 in 2027?',
	side: 'YES',
	odds: 0.12,
	volume: 2_000_000,
	change24h: 0.01,
	endDate: null,
	marketId: 'm1',
	url: 'https://polymarket.com/event/eth-10k',
	confidence: 0.9,
	at: '2026-11-26T00:00:00Z',
};

const market = (yes: number, closed = false): Market => ({
	id: 'm1',
	question: card.question,
	eventTitle: '',
	slug: 'eth-10k',
	yes,
	volume: 1,
	change24h: null,
	endDate: null,
	closed,
});

/** A fake Telegram API that records every call. */
function fakeTelegram() {
	const sent: { method: string; body: Record<string, unknown> }[] = [];
	const fetchFn = (async (url: string | URL, init?: RequestInit) => {
		const method = String(url).split('/').pop()!;
		const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
		sent.push({ method, body });
		const result = method === 'getMe' ? { username: 'PricedInBot' } : method === 'getUpdates' ? [] : { message_id: sent.length };
		return new Response(JSON.stringify({ ok: true, result }));
	}) as typeof fetch;
	return { sent, fetchFn };
}

function makeBot(cards: Card[], marketNow: Market | null = market(0.2)) {
	const tg = fakeTelegram();
	const onCard: Card[] = [];
	let priced = 0;
	const bot = new TelegramBot({
		token: 'x',
		shareChatId: '99',
		dataDir: mkdtempSync(path.join(tmpdir(), 'pi-')),
		price: async () => (priced++, cards),
		getMarket: async () => marketNow,
		positions: async () => [],
		onCard: (c) => onCard.push(c),
		fetchFn: tg.fetchFn,
	});
	return { bot, tg, onCard, priced: () => priced };
}

const msg = (text: string, extra: Partial<TelegramMessage> = {}): TelegramMessage => ({
	message_id: 42,
	text,
	chat: { id: -100, type: 'supergroup', title: 'Crypto Chat' },
	from: { id: 7, first_name: 'Ada', username: 'ada' },
	...extra,
});

test('chat lines that are not predictions never reach the model', () => {
	assert.equal(looksLikePrediction('lol'), false);
	assert.equal(looksLikePrediction('see you at the office'), false);
	assert.equal(looksLikePrediction('/price something'), false);
	assert.equal(looksLikePrediction('ETH is going to 10k by next summer'), true);
	assert.equal(looksLikePrediction('Bitcoin will never see 50k again'), true);
	assert.equal(looksLikePrediction('Arsenal win the league in 2027, calling it'), true);
});

test('a prediction in a group gets an odds reply to that message, a receipt, and a glasses card', async () => {
	const { bot, tg, onCard } = makeBot([card]);
	await bot.handle(msg('ETH is going to 10k by the end of 2027'));
	const reply = tg.sent.find((s) => s.method === 'sendMessage')!;
	assert.equal(reply.body.chat_id, -100);
	assert.deepEqual(reply.body.reply_parameters, { message_id: 42, allow_sending_without_reply: true });
	assert.match(String(reply.body.text), /12%/);
	assert.equal(onCard.length, 1);
	assert.deepEqual(onCard[0].source, { kind: 'telegram', chat: 'Crypto Chat', from: '@ada' });

	await bot.handle(msg('/receipts'));
	const receipts = tg.sent.filter((s) => s.method === 'sendMessage').pop()!;
	assert.match(String(receipts.body.text), /@ada: "Ethereum reaches \$10k in 2027"/);
	assert.match(String(receipts.body.text), /called at 12%, now 20% \(up 8 pts\)/);
});

test('no market means no reply in the chat, and no model call for small talk', async () => {
	const { bot, tg, priced } = makeBot([]);
	await bot.handle(msg('Solana will flip Ethereum this cycle'));
	assert.equal(tg.sent.length, 0);
	await bot.handle(msg('good morning everyone'));
	assert.equal(priced(), 1);
});

test('/price answers even when nothing is found, and asks for a sentence when empty', async () => {
	const { bot, tg } = makeBot([]);
	await bot.handle(msg('/price aliens land'));
	assert.match(String(tg.sent.at(-1)!.body.text), /No open market/);
	await bot.handle(msg('/price'));
	assert.match(String(tg.sent.at(-1)!.body.text), /\/price Bitcoin/);
});

test('messages from bots and commands for other bots are ignored', async () => {
	const { bot, tg } = makeBot([card]);
	await bot.start();
	bot.stop();
	const before = tg.sent.length;
	await bot.handle(msg('ETH is going to 10k this year', { from: { id: 1, is_bot: true, first_name: 'X' } }));
	await bot.handle(msg('/receipts@SomeOtherBot'));
	assert.equal(tg.sent.length, before);
});

test('sharing a glasses card goes to the configured chat', async () => {
	const { bot, tg } = makeBot([]);
	await bot.share(card);
	assert.equal(tg.sent.at(-1)!.body.chat_id, '99');
});

test('receipts score settled markets as right or wrong and rank good calls first', () => {
	const base: Call = { chatId: 1, from: 'Ada', claim: 'x', question: 'q', marketId: 'm1', side: 'YES', oddsThen: 0.1, url: '', at: '' };
	assert.equal(score(base, market(1, true)).outcome, 'right');
	assert.equal(score(base, market(0, true)).outcome, 'wrong');
	assert.equal(score({ ...base, side: 'NO' }, market(0, true)).outcome, 'right');
	assert.equal(score(base, market(0.5)).outcome, 'open');

	const ranked = rank([
		score({ ...base, from: 'Wrong' }, market(0, true)),
		score({ ...base, from: 'Rising', oddsThen: 0.3 }, market(0.6)),
		score({ ...base, from: 'Right' }, market(1, true)),
	]);
	assert.deepEqual(ranked.map((r) => r.from), ['Right', 'Rising', 'Wrong']);
	assert.match(receiptsText([], 'Crypto Chat'), /No predictions recorded in Crypto Chat/);
});

test('a Telegram card on the glasses names who said it and still fits the display', () => {
	const lines = glassesCard({ ...card, source: { kind: 'telegram', chat: 'Crypto Chat', from: '@ada' } }).split('\n');
	assert.equal(lines[0], '@ada in Crypto Chat:');
	assert.ok(lines.length <= 6);
	for (const l of lines) assert.ok(l.length <= LINE, l);
	assert.equal(displayName({ id: 1, first_name: 'Femi', last_name: 'O' }), 'Femi O');
});

test('the glasses text lines fit: claim on two lines, details and controls on one each', () => {
	for (const c of [card, { ...card, source: { kind: 'telegram' as const, chat: 'A very long group name for testing', from: '@someone_long' } }]) {
		const s = cardScreen(c, { index: 0, total: 2 });
		assert.ok(s.claim.split('\n').length <= 2);
		assert.equal(s.meta.split('\n').length, 1);
		for (const l of [...s.claim.split('\n'), s.meta]) assert.ok(l.length <= LINE, l);
		assert.match(s.hint, /1\/2/);
	}
	assert.match(listeningScreenText(true, '', 0).hint, /tap: listen/);
	assert.match(listeningScreenText(false, 'the Fed cuts', 2).claim, /Heard: "the Fed cuts"/);
});

test('tap-to-listen: the screen says the mic is off, and counts down while listening', () => {
	const off = listeningScreenText(true, '', 0, 0);
	assert.match(off.claim, /Mic off/);
	assert.match(off.meta, /30 seconds/);
	const on = listeningScreenText(false, '', 1, 12);
	assert.match(on.meta, /12s more, then mic off/);
	assert.match(on.hint, /tap: stop/);
	for (const l of [off.claim, off.meta, on.meta]) assert.ok(l.length <= LINE, l);
});
