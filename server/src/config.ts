// Settings, read once from the environment (and server/.env if present).

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.resolve(here, '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const str = (name: string, fallback = '') => (process.env[name] ?? fallback).trim();
const num = (name: string, fallback: number) => {
	const value = Number(process.env[name]);
	return Number.isFinite(value) && process.env[name] !== '' ? value : fallback;
};

export const config = {
	port: num('PORT', 8787),
	stt: {
		baseUrl: str('STT_BASE_URL', 'https://api.groq.com/openai/v1'),
		apiKey: str('STT_API_KEY'),
		model: str('STT_MODEL', 'whisper-large-v3-turbo'),
	},
	llm: {
		baseUrl: str('LLM_BASE_URL', 'https://api.groq.com/openai/v1'),
		apiKey: str('LLM_API_KEY'),
		model: str('LLM_MODEL', 'llama-3.3-70b-versatile'),
	},
	minConfidence: num('MATCH_MIN_CONFIDENCE', 0.7),
	telegram: {
		token: str('TELEGRAM_BOT_TOKEN'),
		chatId: str('TELEGRAM_CHAT_ID'),
	},
	paperStake: num('PAPER_STAKE', 10),
	dataDir: path.resolve(here, '../data'),
};

export function missingSettings(): string[] {
	const missing: string[] = [];
	if (!config.stt.apiKey) missing.push('STT_API_KEY');
	if (!config.llm.apiKey) missing.push('LLM_API_KEY');
	return missing;
}
