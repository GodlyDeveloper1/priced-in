// Speech to text through any OpenAI-compatible /audio/transcriptions endpoint
// (Groq Whisper by default, OpenAI Whisper also works).

import { config } from './config.ts';
import { isModelMissing, listModels, pickModel, withRateLimit } from './llm.ts';
import { toWav } from './segmenter.ts';

const VOCABULARY =
	'Predictions about markets: Bitcoin, BTC, Ethereum, ETH, Solana, SOL, XRP, Dogecoin, Polymarket, the Fed, rate cut, ' +
	'S&P 500, Nasdaq, Nvidia, Tesla, OpenAI, GPT, Anthropic, SpaceX, recession, inflation, Premier League, Champions League, ' +
	'Super Bowl, NBA, World Cup, election, 150k, 10k.';

/** Phrases Whisper is known to invent on silence or noise. */
const HALLUCINATIONS = [
	/^thank(s| you)( for watching)?[.!]?$/i,
	/^(bye|you)[.!]?$/i,
	/^\W*$/,
	/predictions about markets/i, // the vocabulary hint echoed back on silence
];

let speechModel = config.stt.model;

export async function transcribe(pcm: Buffer): Promise<string> {
	try {
		return await transcribeOnce(pcm);
	} catch (err) {
		const e = err as Error & { status?: number; body?: string };
		if (!e.status || !isModelMissing(e.status, e.body ?? '')) throw err;
		const next = pickModel(await listModels(config.stt.baseUrl, config.stt.apiKey), 'speech');
		if (!next || next === speechModel) throw err;
		console.log(`Speech model ${speechModel} is not available; switching to ${next}. Set STT_MODEL=${next} in server/.env to skip this check.`);
		speechModel = next;
		return transcribeOnce(pcm);
	}
}

async function transcribeOnce(pcm: Buffer): Promise<string> {
	const form = new FormData();
	form.append('file', new Blob([new Uint8Array(toWav(pcm))], { type: 'audio/wav' }), 'utterance.wav');
	form.append('model', speechModel);
	form.append('response_format', 'json');
	form.append('language', 'en');
	// Words Whisper should expect, so "BTC" is not heard as "PTC".
	form.append('prompt', VOCABULARY);

	const res = await withRateLimit(() =>
		fetch(`${config.stt.baseUrl}/audio/transcriptions`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${config.stt.apiKey}` },
			body: form,
		}),
	);
	if (!res.ok) {
		const text = await res.text();
		throw Object.assign(new Error(`Speech to text failed: ${res.status} ${text}`), { status: res.status, body: text });
	}
	const body = (await res.json()) as { text?: string };
	const text = (body.text ?? '').trim();
	return HALLUCINATIONS.some((re) => re.test(text)) ? '' : text;
}
