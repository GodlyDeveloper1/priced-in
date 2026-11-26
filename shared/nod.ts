// Head-nod detection from the G2's motion sensor (IMU).
//
// The SDK streams x, y, z readings but does not document whether they are
// angles or accelerations, and the axis a nod moves along depends on how the
// sensor sits in the frame. So nothing is hard-coded: the wearer nods a few
// times once, `calibrate` learns which axis a nod moves and by how much, and
// `NodDetector` then looks for that same down-and-up swing.
//
// A nod is: on the learned axis, a swing of at least ~60% of the calibrated
// size that leaves the resting level and comes back within 1.2 s, while the
// other axes move clearly less (so walking or shaking the head does not count).

export type Axis = 'x' | 'y' | 'z';
export interface Sample {
	x: number;
	y: number;
	z: number;
}
export interface Calibration {
	axis: Axis;
	/** Peak-to-peak size of a calibration nod on that axis. */
	amplitude: number;
}

const AXES: Axis[] = ['x', 'y', 'z'];

function peakToPeak(values: number[]): number {
	let min = Infinity;
	let max = -Infinity;
	for (const v of values) {
		if (v < min) min = v;
		if (v > max) max = v;
	}
	return values.length ? max - min : 0;
}

/**
 * Learns the nod axis from a few seconds of samples recorded while the
 * wearer nods. Returns null when no axis clearly dominates (no nod, or the
 * wearer moved in every direction).
 */
export function calibrate(samples: Sample[]): Calibration | null {
	if (samples.length < 10) return null;
	const spans = AXES.map((axis) => ({ axis, span: peakToPeak(samples.map((s) => s[axis])) })).sort(
		(a, b) => b.span - a.span,
	);
	const [best, second] = spans;
	if (best.span <= 0 || best.span < second.span * 1.3) return null;
	return { axis: best.axis, amplitude: best.span };
}

export interface NodOptions {
	windowMs?: number;
	cooldownMs?: number;
	/** Share of the calibrated swing a nod must reach. */
	minShare?: number;
}

export class NodDetector {
	private readonly windowMs: number;
	private readonly cooldownMs: number;
	private readonly minShare: number;
	private history: { t: number; s: Sample }[] = [];
	private rest: Sample | null = null;
	private lastNod = -Infinity;

	constructor(
		private readonly cal: Calibration,
		options: NodOptions = {},
	) {
		this.windowMs = options.windowMs ?? 1200;
		this.cooldownMs = options.cooldownMs ?? 1500;
		this.minShare = options.minShare ?? 0.6;
	}

	/** Feeds one reading. Returns true exactly when a nod completes. */
	push(sample: Sample, t: number): boolean {
		// Resting level: a slow average, so the swing of a nod barely moves it.
		this.rest = this.rest
			? {
					x: this.rest.x * 0.97 + sample.x * 0.03,
					y: this.rest.y * 0.97 + sample.y * 0.03,
					z: this.rest.z * 0.97 + sample.z * 0.03,
				}
			: { ...sample };

		this.history.push({ t, s: sample });
		while (this.history.length && t - this.history[0].t > this.windowMs) this.history.shift();
		if (t - this.lastNod < this.cooldownMs || this.history.length < 5) return false;

		const axis = this.cal.axis;
		const main = this.history.map((h) => h.s[axis]);
		const span = peakToPeak(main);
		if (span < this.cal.amplitude * this.minShare) return false;

		// The other axes must move clearly less than the nod axis.
		for (const other of AXES) {
			if (other !== axis && peakToPeak(this.history.map((h) => h.s[other])) > span * 0.7) return false;
		}

		// Out and back: the window must start and end near the resting level,
		// with the big swing in between. This holds whether the sensor reports
		// head angle (goes down, comes back) or acceleration (swings both ways).
		const restLevel = this.rest[axis];
		const band = span * 0.25;
		const near = (v: number) => Math.abs(v - restLevel) < band;
		if (!near(main[0]) || !near(main[main.length - 1])) return false;

		this.lastNod = t;
		this.history = [];
		return true;
	}
}
