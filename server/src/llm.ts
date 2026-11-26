// A JSON-returning chat call to any OpenAI-compatible /chat/completions endpoint.

import { config } from './config.ts';

export type ChatFn = (system: string, user: string) => Promise<unknown>;

/**
 * Providers retire models often. When the configured model is gone, ask the
 * provider which models this key can use and pick the best fit, in this order.
 */
const CHAT_PREFERENCE = [/gpt-oss-120b/i, /llama.*(70b|maverick)/i, /qwen.*(32b|235b)/i, /kimi/i, /gpt-oss/i, /llama/i];
const SPEECH_PREFERENCE = [/whisper-large-v3-turbo/i, /whisper-large/i, /whisper/i, /transcribe/i];
const NOT_CHAT = /whisper|tts|guard|embed|transcribe|speech|audio|vision-only|moderation/i;

export async function listModels(baseUrl: string, apiKey: string, fetchFn: typeof fetch = fetch): Promise<string[]> {
	const res = await fetchFn(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
	if (!res.ok) throw new Error(`Could not list models: ${res.status} ${await res.text()}`);
	const body = (await res.json()) as { data?: { id?: string }[] };
	return (body.data ?? []).map((m) => String(m.id ?? '')).filter(Boolean);
}

export function pickModel(available: string[], kind: 'chat' | 'speech'): string | null {
	const pool = kind === 'chat' ? available.filter((id) => !NOT_CHAT.test(id)) : available;
	for (const re of kind === 'chat' ? CHAT_PREFERENCE : SPEECH_PREFERENCE) {
		const hit = pool.find((id) => re.test(id));
		if (hit) return hit;
	}
	return kind === 'chat' ? (pool[0] ?? null) : null;
}

export const isModelMissing = (status: number, text: string) =>
	status === 404 || /model_not_found|does not exist|decommissioned|not found/i.test(text);

let chatModel = config.llm.model;

/**
 * How long a provider asks us to wait after a rate limit (429), in ms.
 * Groq says so in the retry-after header and in the message ("try again in 5.7s").
 */
export function retryDelay(headers: Headers | null, text: string): number {
	const header = Number(headers?.get('retry-after'));
	if (Number.isFinite(header) && header > 0) return header * 1000;
	const match = /try again in ([\d.]+)\s*(ms|s)/i.exec(text);
	if (match) return Number(match[1]) * (match[2].toLowerCase() === 'ms' ? 1 : 1000);
	return 2000;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends a request, and when the provider says "too many requests", waits as
 * long as it asks (plus a little) and tries again, up to `attempts` times.
 * Free tiers have per-minute limits that a busy group chat or a test run can hit.
 */
export async function withRateLimit(send: () => Promise<Response>, attempts = 6): Promise<Response> {
	for (let i = 1; ; i++) {
		const res = await send();
		if (res.status !== 429 || i >= attempts) return res;
		const wait = retryDelay(res.headers, await res.clone().text()) + 250;
		console.log(`Rate limited by the provider; waiting ${(wait / 1000).toFixed(1)} s (attempt ${i} of ${attempts}).`);
		await sleep(Math.min(wait, 30_000));
	}
}

export const chatJson: ChatFn = async (system, user) => {
	try {
		return await chatOnce(system, user);
	} catch (err) {
		const e = err as Error & { status?: number; body?: string };
		if (!e.status || !isModelMissing(e.status, e.body ?? '')) throw err;
		const next = pickModel(await listModels(config.llm.baseUrl, config.llm.apiKey), 'chat');
		if (!next || next === chatModel) throw err;
		console.log(`Model ${chatModel} is not available; switching to ${next}. Set LLM_MODEL=${next} in server/.env to skip this check.`);
		chatModel = next;
		return chatOnce(system, user);
	}
};

async function chatOnce(system: string, user: string): Promise<unknown> {
	const res = await withRateLimit(() => fetch(`${config.llm.baseUrl}/chat/completions`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${config.llm.apiKey}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			model: chatModel,
			temperature: 0,
			response_format: { type: 'json_object' },
			messages: [
				{ role: 'system', content: system },
				{ role: 'user', content: user },
			],
		}),
	}));
	if (!res.ok) {
		const text = await res.text();
		throw Object.assign(new Error(`Language model failed: ${res.status} ${text}`), { status: res.status, body: text });
	}
	const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
	return parseJson(body.choices?.[0]?.message?.content ?? '');
}

/** Parses model output that should be JSON, tolerating a ```json fence around it. */
export function parseJson(text: string): unknown {
	const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
	try {
		return JSON.parse(trimmed);
	} catch {
		const start = trimmed.indexOf('{');
		const end = trimmed.lastIndexOf('}');
		if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
		throw new Error(`Language model did not return JSON: ${text.slice(0, 200)}`);
	}
}
