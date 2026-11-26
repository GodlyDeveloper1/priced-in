// Text for the 576 x 288 monochrome display, and for Telegram.
//
// The glasses show plain text in one container, so the layout is built from
// lines. Each line stays short enough to fit without wrapping at the default
// font (about 34 characters), and the card is at most 6 lines.

import type { Card } from './card.ts';

export const LINE = 34;

export function shorten(text: string, max = LINE): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	if (clean.length <= max) return clean;
	const cut = clean.slice(0, max - 1);
	const space = cut.lastIndexOf(' ');
	return `${space > max * 0.4 ? cut.slice(0, space) : cut}…`;
}

export function pct(odds: number): string {
	const p = odds * 100;
	if (p > 0 && p < 1) return '<1%';
	if (p < 100 && p > 99) return '>99%';
	return `${Math.round(p)}%`;
}

export function money(n: number): string {
	if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
	if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
	if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
	return `$${Math.round(n)}`;
}

export function trend(change: number | null): string {
	if (change === null || Math.abs(change) < 0.005) return 'flat today';
	const points = Math.round(Math.abs(change) * 100);
	return `${change > 0 ? 'up' : 'down'} ${points} pts today`;
}

/** Wraps text onto at most `lines` lines of `width`, shortening the last one if needed. */
export function wrap(text: string, width = LINE, lines = 2): string[] {
	const words = text.replace(/\s+/g, ' ').trim().split(' ');
	const out: string[] = [];
	let line = '';
	for (let i = 0; i < words.length; i++) {
		const next = line ? `${line} ${words[i]}` : words[i];
		if (next.length <= width) {
			line = next;
			continue;
		}
		if (out.length === lines - 1) {
			out.push(shorten(words.slice(i - (line ? line.split(' ').length : 0)).join(' '), width));
			return out;
		}
		out.push(line || shorten(words[i], width));
		line = line ? words[i] : '';
	}
	if (line) out.push(line);
	return out;
}

/** The card on the glasses. */
export function glassesCard(card: Card, position?: { index: number; total: number }): string {
	const counter = position && position.total > 1 ? `   ${position.index + 1}/${position.total}` : '';
	const claim = wrap(`"${card.claim}"`);
	// A claim from Telegram says who said it and where, in place of the spacer line.
	const top = card.source ? [shorten(`${card.source.from} in ${card.source.chat}:`)] : [];
	return [
		...top,
		...claim,
		...(card.source ? [] : ['']),
		`MARKET SAYS ${pct(card.odds)}${counter}`,
		shorten(`${money(card.volume)} traded, ${trend(card.change24h)}`),
		'tap: paper bet · hold: share',
	].join('\n');
}

export function listeningScreen(paused: boolean, note = ''): string {
	return [
		paused ? 'PAUSED' : 'LISTENING',
		'',
		note ? shorten(note, LINE * 2) : 'Odds appear when someone',
		note ? '' : 'predicts something.',
		'',
		paused ? 'tap: listen' : 'tap: pause · 2x tap: exit',
	].join('\n');
}

/** The message sent to Telegram. */
export function telegramText(card: Card): string {
	return [
		`🗣 "${card.claim}"`,
		`📊 Polymarket gives it ${pct(card.odds)}`,
		`${card.side === 'YES' ? '' : '(betting NO on) '}${card.question}`,
		`${money(card.volume)} traded, ${trend(card.change24h)}`,
		card.url,
		'— Priced In, from Even G2',
	].join('\n');
}

/** Text for the three lines under the pictures: bright claim, dimmer details, dimmest controls. */
export interface ScreenText {
	claim: string;
	meta: string;
	hint: string;
}

const shortDate = (iso: string | null) => {
	if (!iso) return '';
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

export function cardScreen(card: Card, position?: { index: number; total: number }): ScreenText {
	const who = card.source ? `${card.source.from} in ${card.source.chat}` : '';
	const ends = shortDate(card.endDate);
	const facts = [money(card.volume) + ' traded', ends && `ends ${ends}`].filter(Boolean).join(' · ');
	const counter = position && position.total > 1 ? `   ${position.index + 1}/${position.total}` : '';
	return {
		claim: wrap(`"${card.claim}"`, LINE, 2).join('\n'),
		// One line only: from a chat, who said it comes first, then the volume.
		meta: who ? shorten(`${who} · ${money(card.volume)} traded`) : shorten(facts),
		hint: `tap: paper bet · hold: share${counter}`,
	};
}

export function listeningScreenText(paused: boolean, heard: string, cards: number): ScreenText {
	return {
		claim: heard ? wrap(`Heard: "${heard}"`, LINE, 2).join('\n') : paused ? 'Paused. Nothing is being heard.' : 'Say something about the future.',
		meta: paused ? 'Tap to start listening again.' : 'Odds appear when someone predicts.',
		hint: [paused ? 'tap: listen' : 'tap: pause', cards ? `swipe: ${cards} card${cards === 1 ? '' : 's'}` : '', '2x tap: exit'].filter(Boolean).join(' · '),
	};
}
