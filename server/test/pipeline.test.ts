import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glassesCard, money, pct, shorten, telegramText, trend, wrap, LINE } from '../../shared/format.ts';
import { parseJson, pickModel, retryDelay, withRateLimit } from '../src/llm.ts';
import { getHistory, parseSearch, rankByQuery, type Market } from '../src/polymarket.ts';
import { price, judge, findCandidates, type Card } from '../src/pricer.ts';
import { rms, Segmenter, toWav } from '../src/segmenter.ts';
import { value } from '../src/paper.ts';

// ---------- segmenter ----------

const tone = (ms: number, amp: number) => {
	const n = (16000 * ms) / 1000;
	const b = Buffer.alloc(n * 2);
	for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * Math.sin((2 * Math.PI * 220 * i) / 16000)), i * 2);
	return b;
};

test('one sentence between pauses becomes one utterance', () => {
	const out: Buffer[] = [];
	const seg = new Segmenter((pcm) => out.push(pcm));
	seg.push(tone(500, 20)); // room noise
	seg.push(tone(1500, 6000)); // speech
	seg.push(tone(1000, 20)); // pause
	assert.equal(out.length, 1);
	assert.ok(out[0].length >= 1500 * 32, 'keeps the whole sentence');
});

test('a click shorter than half a second is dropped', () => {
	const out: Buffer[] = [];
	const seg = new Segmenter((pcm) => out.push(pcm));
	seg.push(tone(300, 20));
	seg.push(tone(200, 6000));
	seg.push(tone(1000, 20));
	assert.equal(out.length, 0);
});

test('very long speech is cut at the maximum length', () => {
	const out: Buffer[] = [];
	const seg = new Segmenter((pcm) => out.push(pcm), { maxMs: 3000 });
	seg.push(tone(7000, 6000));
	assert.equal(out.length, 2);
});

test('flush hands over speech in progress', () => {
	const out: Buffer[] = [];
	const seg = new Segmenter((pcm) => out.push(pcm));
	seg.push(tone(1200, 6000));
	seg.flush();
	assert.equal(out.length, 1);
});

test('wav header describes 16 kHz mono 16-bit audio', () => {
	const wav = toWav(Buffer.alloc(3200));
	assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
	assert.equal(wav.readUInt32LE(24), 16000);
	assert.equal(wav.readUInt16LE(22), 1);
	assert.equal(wav.readUInt32LE(40), 3200);
	assert.equal(rms(Buffer.alloc(640)), 0);
});

// ---------- polymarket ----------

const searchBody = {
	events: [
		{
			title: 'Bitcoin price end of 2026',
			slug: 'bitcoin-price-2026',
			markets: [
				{ id: '1', question: 'Will Bitcoin reach $150,000 in 2026?', outcomes: '["Yes", "No"]', outcomePrices: '["0.07", "0.93"]', clobTokenIds: '["tok-yes", "tok-no"]', volume: '4200000', oneDayPriceChange: -0.02, active: true, closed: false, endDate: '2026-12-31T00:00:00Z' },
				{ id: '2', question: 'Will Bitcoin reach $50,000 in 2026?', outcomes: ['Yes', 'No'], outcomePrices: ['0.40', '0.60'], volume: 900, closed: true },
				{ id: '3', question: 'Which coin wins?', outcomes: '["BTC", "ETH", "SOL"]', outcomePrices: '["0.5", "0.3", "0.2"]' },
			],
		},
	],
};

test('search results keep open yes/no markets only', () => {
	const markets = parseSearch(searchBody);
	assert.equal(markets.length, 1);
	assert.deepEqual(
		{ ...markets[0] },
		{
			id: '1',
			question: 'Will Bitcoin reach $150,000 in 2026?',
			eventTitle: 'Bitcoin price end of 2026',
			slug: 'bitcoin-price-2026',
			yes: 0.07,
			volume: 4200000,
			change24h: -0.02,
			endDate: '2026-12-31T00:00:00Z',
			closed: false,
			yesToken: 'tok-yes',
		},
	);
	assert.deepEqual(parseSearch({}), []);
	assert.deepEqual(parseSearch(null), []);
});

// ---------- pricer ----------

const btc: Market = parseSearch(searchBody)[0];
const other: Market = { ...btc, id: '9', question: 'Will Ethereum reach $10,000 in 2026?', yes: 0.03 };

/** A stand-in language model that answers by which prompt it receives. */
function fakeChat(extract: unknown, verdict: unknown) {
	return async (system: string) => (system.includes('Find claims') ? extract : verdict);
}

test('a claim that a market settles becomes a card, with the odds of the claim side', async () => {
	const cards = await price('Bitcoin will definitely not hit 150k this year', {
		chat: fakeChat(
			{ claims: [{ claim: 'Bitcoin will not reach 150k in 2026', queries: ['bitcoin 150k', 'bitcoin 2026'] }] },
			{ match: 1, side: 'NO', confidence: 0.9, reason: 'same event' },
		),
		search: async () => [btc, other],
		history: async () => [0.2, 0.1, 0.07],
		minConfidence: 0.7,
	});
	assert.equal(cards.length, 1);
	assert.deepEqual(cards[0].history?.map((p) => Math.round(p * 100)), [80, 90, 93], 'history is flipped to the claim side');
	assert.equal(cards[0].side, 'NO');
	assert.equal(Math.round(cards[0].odds * 100), 93);
	assert.equal(cards[0].change24h, 0.02, 'the claim side moves opposite to YES');
	assert.equal(cards[0].url, 'https://polymarket.com/event/bitcoin-price-2026');
});

test('below the confidence bar, no card is shown and the claim is reported as having no market', async () => {
	const none: string[] = [];
	const cards = await price('Bitcoin hits 150k', {
		chat: fakeChat({ claims: [{ claim: 'Bitcoin hits 150k', queries: ['bitcoin'] }] }, { match: 1, side: 'YES', confidence: 0.5 }),
		search: async () => [btc],
		minConfidence: 0.7,
		onNoMarket: (claim) => none.push(claim),
	});
	assert.deepEqual(cards, []);
	assert.deepEqual(none, ['Bitcoin hits 150k']);
});

test('no claims, no searches, and no "no market" message for small talk', async () => {
	let searched = 0;
	let noMarket = 0;
	const cards = await price('I had pasta for lunch', {
		chat: fakeChat({ claims: [] }, {}),
		search: async () => (searched++, [btc]),
		minConfidence: 0.7,
		onNoMarket: () => noMarket++,
	});
	assert.deepEqual(cards, []);
	assert.equal(searched, 0);
	assert.equal(noMarket, 0);
});

test('the judge saying -1 or nonsense means no match', async () => {
	assert.equal(await judge(fakeChat({}, { match: -1 }), 'x', [btc]), null);
	assert.equal(await judge(fakeChat({}, { match: 7 }), 'x', [btc]), null);
	assert.equal(await judge(fakeChat({}, 'not json'), 'x', [btc]), null);
	assert.equal(await judge(fakeChat({}, { match: 1 }), 'x', []), null);
});

test('candidates from several queries are merged once each, and a failing query is skipped', async () => {
	const found = await findCandidates(async (q) => {
		if (q === 'broken') throw new Error('down');
		return q === 'a' ? [btc, other] : [other];
	}, ['a', 'b', 'broken']);
	assert.deepEqual(found.map((m) => m.id), ['1', '9']);
});

test('model output wrapped in a code fence still parses', () => {
	assert.deepEqual(parseJson('```json\n{"claims": []}\n```'), { claims: [] });
	assert.deepEqual(parseJson('Sure! {"a": 1} hope that helps'), { a: 1 });
	assert.throws(() => parseJson('no json here'));
});

// ---------- formatting ----------

const card: Card = {
	id: 'c1',
	claim: 'Bitcoin will not reach $150k in 2026 no matter what anyone says',
	question: 'Will Bitcoin reach $150,000 in 2026?',
	side: 'NO',
	odds: 0.93,
	volume: 4_200_000,
	change24h: 0.02,
	endDate: null,
	marketId: '1',
	url: 'https://polymarket.com/event/bitcoin-price-2026',
	confidence: 0.9,
	at: '2026-11-25T00:00:00Z',
};

test('the glasses card fits the display: at most 6 lines, none too long', () => {
	const lines = glassesCard(card, { index: 0, total: 3 }).split('\n');
	assert.ok(lines.length <= 6);
	for (const line of lines) assert.ok(line.length <= LINE, `too long: ${line}`);
	const odds = lines.find((l) => l.startsWith('MARKET SAYS'))!;
	assert.match(odds, /93%/);
	assert.match(odds, /1\/3/);
	assert.ok(lines[0].length > 20 && lines[1].length > 5, 'long claims wrap onto two lines');
});

test('numbers read naturally', () => {
	assert.equal(pct(0.004), '<1%');
	assert.equal(pct(0.996), '>99%');
	assert.equal(pct(0.07), '7%');
	assert.equal(money(4_200_000), '$4.2M');
	assert.equal(money(12_500), '$13K');
	assert.equal(trend(null), 'flat today');
	assert.equal(trend(-0.031), 'down 3 pts today');
	assert.deepEqual(wrap('one two three four five six', 9, 2), ['one two', 'three…']);
	assert.deepEqual(wrap('short', 9, 2), ['short']);
	assert.equal(shorten('one two three four five', 12), 'one two…');
});

test('the Telegram message names the claim, the odds and the market link', () => {
	const text = telegramText(card);
	assert.match(text, /93%/);
	assert.match(text, /polymarket\.com\/event\/bitcoin-price-2026/);
	assert.match(text, /betting NO/);
});

// ---------- paper ----------

test('a paper position is valued at the current price of its side', () => {
	const p = { id: 'p', marketId: '1', claim: '', question: '', side: 'NO' as const, entry: 0.93, stake: 10, url: '', at: '' };
	const v = value(p, { ...btc, yes: 0.03 }); // NO now 0.97
	assert.equal(v.now, 0.97);
	assert.equal(v.pnl, 0.43);
	assert.equal(value(p, null).pnl, null);
});

test('when the configured model is retired, the best available one is picked', () => {
	const groq = ['whisper-large-v3-turbo', 'llama-guard-4-12b', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'];
	assert.equal(pickModel(groq, 'chat'), 'openai/gpt-oss-120b');
	assert.equal(pickModel(['llama-3.1-8b-instant', 'whisper-large-v3'], 'chat'), 'llama-3.1-8b-instant');
	assert.equal(pickModel(groq, 'speech'), 'whisper-large-v3-turbo');
	assert.equal(pickModel(['gpt-4o-mini'], 'speech'), null);
});

test('price history is read oldest first, and missing history is empty', async () => {
	const fake = (async () => new Response(JSON.stringify({ history: [{ t: 2, p: 0.1 }, { t: 1, p: 0.2 }, { t: 3, p: null }] }))) as unknown as typeof fetch;
	assert.deepEqual(await getHistory({ ...btc }, fake), [0.2, 0.1]);
	assert.deepEqual(await getHistory({ ...btc, yesToken: undefined }, fake), []);
});

test('a rate limit waits as long as the provider asks, then retries', async () => {
	assert.equal(retryDelay(null, 'Please try again in 5.7225s. Need more tokens?'), 5722.5);
	assert.equal(retryDelay(null, 'Please try again in 757.5ms.'), 757.5);
	assert.equal(retryDelay(new Headers({ 'retry-after': '3' }), ''), 3000);
	let calls = 0;
	const res = await withRateLimit(async () => (++calls < 3 ? new Response('try again in 10ms', { status: 429 }) : new Response('ok')));
	assert.equal(calls, 3);
	assert.equal(await res.text(), 'ok');
	calls = 0;
	const gaveUp = await withRateLimit(async () => (calls++, new Response('try again in 1ms', { status: 429 })), 2);
	assert.equal(gaveUp.status, 429);
	assert.equal(calls, 2);
});

test('in a big event, the market the claim names is ranked first, not cut off', () => {
	const teams = ['Buffalo Bills', 'Baltimore Ravens', 'Seattle Seahawks', 'Los Angeles Rams', 'Detroit Lions', 'Denver Broncos', 'Green Bay Packers', 'Philadelphia Eagles', 'San Francisco 49ers', 'Kansas City Chiefs'];
	const markets: Market[] = teams.map((t, i) => ({ ...btc, id: String(i), question: `Will the ${t} win the 2027 NFL League Championship?` }));
	assert.equal(rankByQuery(markets, 'Chiefs Super Bowl 2027')[0].question, 'Will the Kansas City Chiefs win the 2027 NFL League Championship?');
	assert.equal(rankByQuery(markets, 'nothing matches')[0].id, '0', 'with no matches the original order is kept');
});

test('a claim the model marks as not meant (sarcasm, a joke) is dropped', async () => {
	let searched = 0;
	const cards = await price('Sure, Bitcoin hits a million next week, and pigs will fly.', {
		chat: async () => ({ claims: [{ claim: 'Bitcoin reaches $1M next week', queries: ['Bitcoin reach 1000000'], sincere: false }] }),
		search: async () => {
			searched++;
			return [];
		},
		minConfidence: 0.7,
	});
	assert.deepEqual(cards, []);
	assert.equal(searched, 0);
});
