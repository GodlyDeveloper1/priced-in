// Accuracy test: runs every sentence in eval/sentences.json through the same
// pipeline the glasses use (minus speech to text) and writes eval/report.md.
//
//   npm run eval
//
// What it measures:
//   - Silence: sentences with no prediction must produce no card. Scored automatically.
//   - Jokes: sarcasm, teasing and hypotheticals that sound like predictions must
//     also produce no card. `npm run eval -- --jokes` runs just these.
//   - Coverage: predictions that got a card.
//   - Correctness: for every card, the report lists the market it picked.
//     Fill in the "Right?" column by hand; a market that settles a different
//     claim is a miss. Publish the misses too.
//   - Speed: time from sentence to card.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, missingSettings } from './config.ts';
import { pct } from '../../shared/format.ts';
import { chatJson } from './llm.ts';
import { searchMarkets } from './polymarket.ts';
import { price, type Card } from './pricer.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const evalDir = path.resolve(here, '../../eval');
const set = JSON.parse(readFileSync(path.join(evalDir, 'sentences.json'), 'utf8')) as { predict: string[]; silent: string[]; joke: string[] };

interface Row {
	kind: 'predict' | 'silent' | 'joke';
	sentence: string;
	claims: string[];
	nearMiss: string;
	/** Markets the search returned, and why the judge said no (for diagnosing misses). */
	candidates: string[];
	reason: string;
	cards: Card[];
	ms: number;
	error?: string;
}

async function run(kind: Row['kind'], sentence: string): Promise<Row> {
	const row: Row = { kind, sentence, claims: [], nearMiss: '', candidates: [], reason: '', cards: [], ms: 0 };
	const start = performance.now();
	try {
		row.cards = await price(sentence, {
			chat: chatJson,
			search: (q) => searchMarkets(q),
			minConfidence: config.minConfidence,
			trace: (step, detail) => {
				if (step === 'claims') row.claims = (detail as { claim: string }[]).map((c) => c.claim);
				if (step === 'candidates') row.candidates.push(...(detail as { candidates: string[] }).candidates);
				if (step === 'judgement') {
					const j = (detail as { judgement: { question: string; confidence: number; reason: string } | null }).judgement;
					if (j && j.confidence < config.minConfidence) row.nearMiss = `${j.question} (${j.confidence})`;
					if (j) row.reason = j.reason;
				}
			},
		});
	} catch (err) {
		row.error = (err as Error).message;
	}
	row.ms = Math.round(performance.now() - start);
	return row;
}

const cell = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
const median = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	return s.length ? s[Math.floor(s.length / 2)] : 0;
};

async function main() {
	const missing = missingSettings().filter((m) => m !== 'STT_API_KEY');
	if (missing.length) throw new Error(`Set ${missing.join(', ')} in server/.env first`);

	// `npm run eval -- --missed` reruns only the predictions that got no card last time,
	// and prints what search returned for each, to see why.
	if (process.argv.includes('--missed')) return missed();
	if (process.argv.includes('--jokes')) return jokes();
	// `--report` rebuilds report.md from the last run's results.json, without calling any model.
	if (process.argv.includes('--report')) return writeReport(JSON.parse(readFileSync(path.join(evalDir, 'results.json'), 'utf8')) as Row[]);

	const rows: Row[] = [];
	const all = [...set.predict.map((s) => ['predict', s] as const), ...set.silent.map((s) => ['silent', s] as const), ...set.joke.map((s) => ['joke', s] as const)];
	for (const [i, [kind, sentence]] of all.entries()) {
		process.stdout.write(`${i + 1}/${all.length} ${sentence.slice(0, 60)}… `);
		const row = await run(kind, sentence);
		rows.push(row);
		console.log(row.error ? `error: ${row.error}` : row.cards.length ? `card: ${row.cards[0].question}` : 'silent');
	}
	writeReport(rows);
}

/** Writes eval/report.md and eval/results.json from a finished run. */
function writeReport(rows: Row[]) {
	const predict = rows.filter((r) => r.kind === 'predict');
	const silent = rows.filter((r) => r.kind === 'silent');
	const quiet = silent.filter((r) => !r.cards.length && !r.error).length;
	const joke = rows.filter((r) => r.kind === 'joke');
	const jokeQuiet = joke.filter((r) => !r.cards.length && !r.error).length;
	const carded = predict.filter((r) => r.cards.length).length;
	const errors = rows.filter((r) => r.error).length;
	const cardTimes = rows.filter((r) => r.cards.length).map((r) => r.ms);

	const lines = [
		'# Priced In accuracy report',
		'',
		`Run on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC with \`${config.llm.model}\`, confidence bar ${config.minConfidence}. Typed sentences, so speech-to-text errors are not included.`,
		'',
		'## Summary',
		'',
		`- **Stays quiet when nothing is predicted:** ${quiet} of ${silent.length} sentences showed no card.`,
		`- **Not fooled by jokes and sarcasm:** ${jokeQuiet} of ${joke.length} joking or sarcastic sentences showed no card.`,
		`- **Finds a market for predictions:** ${carded} of ${predict.length} predictions got a card. Some predictions have no open market, so 100% is not the goal; a wrong card is worse than none.`,
		`- **Picks the right market:** fill in the "Right?" column below. Count a card as right only if its market settles the same claim.`,
		`- **Speed:** median ${(median(cardTimes) / 1000).toFixed(1)} s from sentence to card.`,
		...(errors ? [`- **Errors:** ${errors} sentences failed (see table).`] : []),
		'',
		'## Predictions',
		'',
		'| Sentence | Claim heard | Market shown | Side | Odds | Sure | Right? |',
		'| --- | --- | --- | --- | --- | --- | --- |',
		...predict.map((r) => {
			const c = r.cards[0];
			return c
				? `| ${cell(r.sentence)} | ${cell(c.claim)} | ${cell(c.question)} | ${c.side} | ${pct(c.odds)} | ${c.confidence} |  |`
				: `| ${cell(r.sentence)} | ${cell(r.claims.join('; ') || '(none)')} | ${r.error ? `error: ${cell(r.error)}` : r.nearMiss ? `none (closest: ${cell(r.nearMiss)})` : 'none'} | | | | |`;
		}),
		'',
		'## Sentences that should get no card',
		'',
		'| Sentence | Result |',
		'| --- | --- |',
		...silent.map(quietRow),
		'',
		'## Jokes and sarcasm that should get no card',
		'',
		'| Sentence | Result |',
		'| --- | --- |',
		...joke.map(quietRow),
		'',
	];

	mkdirSync(evalDir, { recursive: true });
	writeFileSync(path.join(evalDir, 'report.md'), lines.join('\n') + '\n');
	writeFileSync(path.join(evalDir, 'results.json'), JSON.stringify(rows, null, 2));
	console.log(`\nQuiet on ${quiet}/${silent.length}, not fooled by ${jokeQuiet}/${joke.length} jokes, cards on ${carded}/${predict.length}. Report: eval/report.md`);
}

const quietRow = (r: Row) =>
	`| ${cell(r.sentence)} | ${r.error ? `error: ${cell(r.error)}` : r.cards.length ? `**wrong card:** ${cell(r.cards[0].question)}` : 'no card ✓'} |`;

/** Runs only the joke and sarcasm sentences, and writes eval/jokes.md. */
async function jokes() {
	const rows: Row[] = [];
	for (const [i, sentence] of set.joke.entries()) {
		process.stdout.write(`${i + 1}/${set.joke.length} ${sentence.slice(0, 60)}… `);
		const row = await run('joke', sentence);
		rows.push(row);
		console.log(row.error ? `error: ${row.error}` : row.cards.length ? `WRONG CARD: ${row.cards[0].question}` : 'silent ✓');
	}
	const quiet = rows.filter((r) => !r.cards.length && !r.error).length;
	const lines = [
		'# Jokes and sarcasm',
		'',
		`Run on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC with \`${config.llm.model}\`. Sentences that sound like predictions but are not meant: Priced In must show no card.`,
		'',
		`**Not fooled:** ${quiet} of ${rows.length}.`,
		'',
		'| Sentence | Result |',
		'| --- | --- |',
		...rows.map(quietRow),
		'',
	];
	writeFileSync(path.join(evalDir, 'jokes.md'), lines.join('\n') + '\n');
	console.log(`\nNot fooled by ${quiet}/${rows.length} jokes. Report: eval/jokes.md`);
}

async function missed() {
	const last = JSON.parse(readFileSync(path.join(evalDir, 'results.json'), 'utf8')) as Row[];
	const todo = last.filter((r) => r.kind === 'predict' && !r.cards.length).map((r) => r.sentence);
	console.log(`Rerunning ${todo.length} predictions that got no card.\n`);
	for (const sentence of todo) {
		const row = await run('predict', sentence);
		console.log(`• ${sentence}`);
		console.log(`  claim:   ${row.claims.join('; ') || '(none)'}`);
		console.log(`  search:  ${row.candidates.length ? row.candidates.slice(0, 6).join(' | ') : '(no markets found)'}`);
		console.log(`  result:  ${row.error ? `error: ${row.error}` : row.cards.length ? `CARD: ${row.cards[0].question}` : `none${row.reason ? ` (judge: ${row.reason})` : ''}`}\n`);
	}
}

main().catch((err) => {
	console.error(err.message);
	process.exit(1);
});
