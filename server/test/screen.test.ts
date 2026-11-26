import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GlassScreen, STYLES } from '../../app/src/glass/screen.ts';

// The glasses refuse a page that breaks the SDK's rules (for example two
// containers on the same layer), and then nothing after it runs. Check every
// layout the app can fall back to against the SDK's own validator.
test('every glasses layout passes the Even Hub SDK validation', () => {
	for (const style of STYLES) assert.doesNotThrow(() => GlassScreen.page(style), style.name);
});
