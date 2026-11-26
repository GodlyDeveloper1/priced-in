import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calibrate, NodDetector, type Sample } from '../../shared/nod.ts';

const HZ = 50;
const dt = 1000 / HZ;

// Deterministic noise so tests never flake.
let seed = 7;
const noise = (size: number) => {
	seed = (seed * 16807) % 2147483647;
	return ((seed / 2147483647) * 2 - 1) * size;
};

/** Rest, then one dip of `depth` on `axis` lasting `ms`, then rest. */
function motion(axis: keyof Sample, depth: number, ms: number, restMs = 800): Sample[] {
	const out: Sample[] = [];
	const rest = (n: number) => {
		for (let i = 0; i < n; i++) out.push({ x: noise(0.5), y: 10 + noise(0.5), z: 2 + noise(0.5) });
	};
	rest(restMs / dt);
	const steps = ms / dt;
	for (let i = 0; i < steps; i++) {
		const s = { x: noise(0.5), y: 10 + noise(0.5), z: 2 + noise(0.5) };
		s[axis] += -depth * Math.sin((Math.PI * i) / steps);
		out.push(s);
	}
	rest(restMs / dt);
	return out;
}

function run(detector: NodDetector, samples: Sample[]): number {
	let nods = 0;
	samples.forEach((s, i) => {
		if (detector.push(s, i * dt)) nods++;
	});
	return nods;
}

test('calibration finds the axis a nod moves', () => {
	const cal = calibrate([...motion('y', 20, 500), ...motion('y', 18, 500)]);
	assert.equal(cal?.axis, 'y');
	assert.ok(cal!.amplitude > 15);
});

test('calibration gives up when nothing clearly moved', () => {
	assert.equal(calibrate(motion('y', 0, 500)), null);
});

test('one nod is detected once', () => {
	const detector = new NodDetector({ axis: 'y', amplitude: 20 });
	assert.equal(run(detector, motion('y', 20, 500)), 1);
});

test('a small nod still counts, a tiny twitch does not', () => {
	assert.equal(run(new NodDetector({ axis: 'y', amplitude: 20 }), motion('y', 14, 500)), 1);
	assert.equal(run(new NodDetector({ axis: 'y', amplitude: 20 }), motion('y', 4, 500)), 0);
});

test('shaking the head (another axis) is not a nod', () => {
	assert.equal(run(new NodDetector({ axis: 'y', amplitude: 20 }), motion('x', 20, 500)), 0);
});

test('holding the head down without coming back is not a nod', () => {
	const detector = new NodDetector({ axis: 'y', amplitude: 20 });
	const samples = motion('y', 0, 10, 800);
	for (let i = 0; i < 100; i++) samples.push({ x: noise(0.5), y: -10 + noise(0.5), z: 2 + noise(0.5) });
	assert.equal(run(detector, samples), 0);
});

test('two nods far apart are two nods; a second dip inside the cooldown is ignored', () => {
	const apart = [...motion('y', 20, 500), ...motion('y', 20, 500)];
	assert.equal(run(new NodDetector({ axis: 'y', amplitude: 20 }), apart), 2);
	const close = [...motion('y', 20, 400, 300), ...motion('y', 20, 400, 0)];
	assert.equal(run(new NodDetector({ axis: 'y', amplitude: 20 }), close), 1);
});
