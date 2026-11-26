// Cuts the glasses' microphone stream into utterances.
//
// The G2 mic sends PCM s16le, 16 kHz, mono, in small chunks. Whisper works
// best on whole sentences, so we buffer audio while someone is speaking and
// hand over one utterance when they pause. Speech is told apart from silence
// by loudness (RMS) against a noise floor that adapts to the room.

export const SAMPLE_RATE = 16_000;
const FRAME_SAMPLES = 320; // 20 ms
const FRAME_BYTES = FRAME_SAMPLES * 2;

export interface SegmenterOptions {
	/** End an utterance after this much silence. */
	silenceMs?: number;
	/** Cut an utterance that runs this long, even mid-sentence. */
	maxMs?: number;
	/** Drop utterances with less speech than this (coughs, clicks). */
	minSpeechMs?: number;
	/** Keep this much audio from before speech started, so first syllables are not clipped. */
	preRollMs?: number;
	/** Lowest RMS ever treated as speech, whatever the noise floor. */
	minSpeechRms?: number;
}

export class Segmenter {
	private readonly silenceFrames: number;
	private readonly maxFrames: number;
	private readonly minSpeechFrames: number;
	private readonly preRollFrames: number;
	private readonly minSpeechRms: number;

	private pending = Buffer.alloc(0);
	private frames: Buffer[] = [];
	private preRoll: Buffer[] = [];
	private inSpeech = false;
	private speechFrames = 0;
	private silentRun = 0;
	private noiseFloor = 200;

	constructor(
		private readonly onUtterance: (pcm: Buffer) => void,
		options: SegmenterOptions = {},
	) {
		const frames = (ms: number) => Math.round(ms / 20);
		// People pause mid-sentence ("Ethereum hits 10k... by 2027"); wait a full second.
		this.silenceFrames = frames(options.silenceMs ?? 1000);
		this.maxFrames = frames(options.maxMs ?? 12_000);
		this.minSpeechFrames = frames(options.minSpeechMs ?? 500);
		this.preRollFrames = frames(options.preRollMs ?? 200);
		this.minSpeechRms = options.minSpeechRms ?? 350;
	}

	push(chunk: Uint8Array): void {
		this.pending = Buffer.concat([this.pending, Buffer.from(chunk)]);
		while (this.pending.length >= FRAME_BYTES) {
			const frame = this.pending.subarray(0, FRAME_BYTES);
			this.pending = this.pending.subarray(FRAME_BYTES);
			this.frame(Buffer.from(frame));
		}
	}

	/** Hands over whatever is buffered, for example when the mic is paused. */
	flush(): void {
		if (this.inSpeech) this.finish();
	}

	private frame(frame: Buffer): void {
		const level = rms(frame);
		const threshold = Math.max(this.minSpeechRms, this.noiseFloor * 3);
		const loud = level > threshold;

		if (!this.inSpeech) {
			// Track the room's background level while nobody is talking.
			if (!loud) this.noiseFloor = this.noiseFloor * 0.95 + level * 0.05;
			this.preRoll.push(frame);
			if (this.preRoll.length > this.preRollFrames) this.preRoll.shift();
			if (loud) {
				this.inSpeech = true;
				this.frames = [...this.preRoll];
				this.preRoll = [];
				this.speechFrames = 1;
				this.silentRun = 0;
			}
			return;
		}

		this.frames.push(frame);
		if (loud) {
			this.speechFrames++;
			this.silentRun = 0;
		} else {
			this.silentRun++;
		}
		if (this.silentRun >= this.silenceFrames || this.frames.length >= this.maxFrames) this.finish();
	}

	private finish(): void {
		const enough = this.speechFrames >= this.minSpeechFrames;
		const audio = Buffer.concat(this.frames);
		this.inSpeech = false;
		this.frames = [];
		this.speechFrames = 0;
		this.silentRun = 0;
		if (enough) this.onUtterance(audio);
	}
}

export function rms(frame: Buffer): number {
	const samples = frame.length >> 1;
	if (samples === 0) return 0;
	let sum = 0;
	for (let i = 0; i < samples; i++) {
		const s = frame.readInt16LE(i * 2);
		sum += s * s;
	}
	return Math.sqrt(sum / samples);
}

/** Wraps raw PCM s16le mono in a WAV header so speech-to-text services accept it. */
export function toWav(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
	const header = Buffer.alloc(44);
	header.write('RIFF', 0);
	header.writeUInt32LE(36 + pcm.length, 4);
	header.write('WAVE', 8);
	header.write('fmt ', 12);
	header.writeUInt32LE(16, 16); // fmt chunk size
	header.writeUInt16LE(1, 20); // PCM
	header.writeUInt16LE(1, 22); // mono
	header.writeUInt32LE(sampleRate, 24);
	header.writeUInt32LE(sampleRate * 2, 28); // byte rate
	header.writeUInt16LE(2, 32); // block align
	header.writeUInt16LE(16, 34); // bits per sample
	header.write('data', 36);
	header.writeUInt32LE(pcm.length, 40);
	return Buffer.concat([header, pcm]);
}
