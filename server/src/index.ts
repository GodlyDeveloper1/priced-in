// Priced In server: hears the glasses' mic, prices what is said, and pushes
// cards back. One HTTP + WebSocket port, one user.
//
//   WS  /live                binary frames: mic PCM (s16le, 16 kHz, mono)
//                            text frames:   {"type":"action","action":"paper"|"share","cardId":"..."}
//                                           {"type":"flush"} when the mic pauses
//   GET  /api/state          cards, transcript, positions with live P&L, setup status
//   POST /api/utterance      {"text":"..."} price typed text, same as speech
//   POST /api/action         {"action":"paper"|"share","cardId":"..."}

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { config, missingSettings } from './config.ts';
import { chatJson } from './llm.ts';
import { PaperBook, value } from './paper.ts';
import { getHistory, getMarket, searchMarkets } from './polymarket.ts';
import { price, type Card } from './pricer.ts';
import { Segmenter } from './segmenter.ts';
import { transcribe } from './stt.ts';
import { TelegramBot } from './telegram.ts';

const book = new PaperBook(config.dataDir);
const cards: Card[] = [];
const transcript: string[] = [];
const recentMarkets = new Map<string, number>();
const REPEAT_MS = 10 * 60 * 1000;
const clients = new Set<WebSocket>();

function broadcast(message: unknown) {
	const text = JSON.stringify(message);
	for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(text);
}

function log(...parts: unknown[]) {
	console.log(new Date().toISOString().slice(11, 19), ...parts);
}

/** Shows a card on the glasses unless the same market was shown in the last 10 minutes. */
function publish(card: Card): boolean {
	if (Date.now() - (recentMarkets.get(card.marketId) ?? 0) <= REPEAT_MS) return false;
	recentMarkets.set(card.marketId, Date.now());
	cards.unshift(card);
	if (cards.length > 30) cards.pop();
	broadcast({ type: 'card', card });
	log('card:', card.source ? `[${card.source.chat} / ${card.source.from}]` : '', card.claim, '->', card.question, card.side, Math.round(card.odds * 100) + '%');
	return true;
}

const priceText = (text: string, context: string[] = [], onNoMarket?: (claim: string, closest: string | null) => void) =>
	price(text, {
		onNoMarket,
		chat: chatJson,
		search: (q) => searchMarkets(q),
		history: (m) => getHistory(m),
		minConfidence: config.minConfidence,
		context,
		trace: (step, detail) => log(step, JSON.stringify(detail)),
	});

function valuedPositions() {
	return Promise.all(book.all().map(async (p) => value(p, await getMarket(p.marketId).catch(() => null))));
}

const bot: TelegramBot | null = config.telegram.token
	? new TelegramBot({
			token: config.telegram.token,
			shareChatId: config.telegram.chatId || undefined,
			dataDir: config.dataDir,
			price: (text) => priceText(text),
			getMarket: (id) => getMarket(id),
			positions: () => valuedPositions(),
			onCard: (card) => publish(card),
			log,
		})
	: null;
const telegramReady = (): boolean => Boolean(bot && config.telegram.chatId);

// Utterances are priced one at a time so cards arrive in the order things were said.
let queue = Promise.resolve();
function handleUtterance(text: string): Promise<Card[]> {
	const run = queue.then(async () => {
		transcript.push(text);
		if (transcript.length > 30) transcript.shift();
		broadcast({ type: 'transcript', text });
		log('heard:', text);

		const found = await priceText(text, transcript.slice(-4, -1), (claim, closest) => {
			log('no market:', claim, closest ? `(closest: ${closest})` : '');
			broadcast({ type: 'nomarket', claim });
		});
		const fresh = found.filter((c) => publish(c));
		return fresh;
	});
	queue = run.then(
		() => undefined,
		(err) => {
			log('pricing failed:', (err as Error).message);
			broadcast({ type: 'error', message: (err as Error).message });
		},
	);
	return run;
}

async function act(action: string, cardId: string): Promise<string> {
	const card = cards.find((c) => c.id === cardId);
	if (!card) throw new Error('That card is no longer available');
	if (action === 'paper') {
		const p = book.open(card, config.paperStake);
		return `Paper ${p.side} $${p.stake} at ${Math.round(p.entry * 100)}¢`;
	}
	if (action === 'share') {
		if (!bot) throw new Error('Telegram is not set up: add TELEGRAM_BOT_TOKEN to server/.env');
		await bot.share(card);
		return 'Shared to Telegram';
	}
	throw new Error(`Unknown action: ${action}`);
}

async function state() {
	const positions = await valuedPositions();
	return {
		cards,
		transcript,
		positions,
		setup: { missing: missingSettings(), telegram: telegramReady(), bot: Boolean(bot), minConfidence: config.minConfidence },
	};
}

// ---------- HTTP ----------

function send(res: ServerResponse, status: number, body: unknown) {
	res.writeHead(status, {
		'Content-Type': 'application/json',
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Headers': 'Content-Type',
		'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	});
	res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
	const chunks: Buffer[] = [];
	for await (const chunk of req) chunks.push(chunk as Buffer);
	const raw = Buffer.concat(chunks).toString('utf8');
	return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

const server = createServer(async (req, res) => {
	try {
		const url = new URL(req.url ?? '/', 'http://localhost');
		if (req.method === 'OPTIONS') return send(res, 204, {});
		if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true });
		if (req.method === 'GET' && url.pathname === '/') {
			const s = await state();
			return send(res, 200, {
				app: 'Priced In server',
				running: true,
				missingSettings: s.setup.missing,
				telegramBot: s.setup.bot ? 'on' : 'off (add TELEGRAM_BOT_TOKEN)',
				cardsSoFar: s.cards.length,
				endpoints: ['/health', '/api/state', 'POST /api/utterance', 'ws /live'],
			});
		}
		if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, await state());
		if (req.method === 'POST' && url.pathname === '/api/utterance') {
			const { text } = await readJson(req);
			if (typeof text !== 'string' || !text.trim()) return send(res, 400, { error: 'Send {"text": "..."}' });
			return send(res, 200, { cards: await handleUtterance(text.trim()) });
		}
		if (req.method === 'POST' && url.pathname === '/api/action') {
			const { action, cardId } = await readJson(req);
			return send(res, 200, { message: await act(String(action), String(cardId)) });
		}
		send(res, 404, { error: 'Not found' });
	} catch (err) {
		send(res, 500, { error: (err as Error).message });
	}
});

// ---------- WebSocket ----------

const wss = new WebSocketServer({ server, path: '/live' });
wss.on('connection', (ws) => {
	clients.add(ws);
	log('glasses connected');
	const segmenter = new Segmenter((pcm) => {
		transcribe(pcm)
			.then((text) => (text ? handleUtterance(text) : undefined))
			.catch((err) => {
				log('speech to text failed:', (err as Error).message);
				ws.send(JSON.stringify({ type: 'error', message: (err as Error).message }));
			});
	});

	ws.on('message', async (data, isBinary) => {
		if (isBinary) return segmenter.push(data as Buffer);
		try {
			const msg = JSON.parse(data.toString()) as { type?: string; action?: string; cardId?: string };
			if (msg.type === 'flush') segmenter.flush();
			if (msg.type === 'action' && msg.action && msg.cardId) {
				const message = await act(msg.action, msg.cardId);
				ws.send(JSON.stringify({ type: 'ack', ok: true, action: msg.action, message }));
			}
		} catch (err) {
			ws.send(JSON.stringify({ type: 'ack', ok: false, message: (err as Error).message }));
		}
	});
	ws.on('close', () => {
		segmenter.flush();
		clients.delete(ws);
		log('glasses disconnected');
	});
	ws.send(JSON.stringify({ type: 'hello', cards, setup: { missing: missingSettings(), telegram: telegramReady(), bot: Boolean(bot) } }));
});

server.listen(config.port, () => {
	log(`Priced In server on http://localhost:${config.port}`);
	const missing = missingSettings();
	if (missing.length) log(`Missing settings in server/.env: ${missing.join(', ')}`);
	if (!bot) log('Telegram is off until TELEGRAM_BOT_TOKEN is set.');
	else {
		if (!config.telegram.chatId) log('Sharing glasses cards to Telegram needs TELEGRAM_CHAT_ID.');
		const startBot = (): void => {
			bot.start().catch((err) => {
				log('Telegram bot could not start, retrying in 30 s:', (err as Error).message);
				setTimeout(startBot, 30_000);
			});
		};
		startBot();
	}
});
