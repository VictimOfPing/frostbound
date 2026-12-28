/** All sounds are synthesized here with WebAudio: there are no audio files. */
const SCALE = [523.25, 587.33, 698.46, 783.99, 880, 1046.5];

export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private isMuted: boolean;

  constructor(muted: boolean) {
    this.isMuted = muted;
  }

  get muted(): boolean {
    return this.isMuted;
  }

  set muted(value: boolean) {
    this.isMuted = value;
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(value ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  /** Browsers only allow audio after a user gesture, so this is called from the first input. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = this.isMuted ? 0 : 0.5;
    this.out.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.startWind();
  }

  slide(cells: number): void {
    this.hiss(0.08 + cells * 0.045, 1400, 2600, 0.1);
  }
  bump(): void {
    this.tone(150, 80, 0.09, 'sine', 0.35);
  }
  refuse(): void {
    this.tone(120, 100, 0.07, 'triangle', 0.2);
  }
  /** Each ember in a level rings one note higher. */
  ember(nth: number): void {
    const note = SCALE[nth % SCALE.length]!;
    this.tone(note, note, 0.5, 'sine', 0.22);
    this.tone(note * 2, note * 2, 0.3, 'sine', 0.08, 0.03);
  }
  crack(): void {
    this.hiss(0.05, 3500, 2500, 0.3);
    this.hiss(0.09, 2200, 900, 0.25, 0.05);
  }
  push(): void {
    this.tone(210, 120, 0.12, 'triangle', 0.35);
    this.hiss(0.25, 700, 1300, 0.12, 0.03);
  }
  plug(): void {
    this.hiss(0.3, 900, 300, 0.4);
    this.tone(110, 60, 0.25, 'sine', 0.4);
  }
  splash(): void {
    this.hiss(0.35, 1200, 300, 0.45);
    this.hiss(0.9, 5000, 3000, 0.14, 0.1);
  }
  win(): void {
    [0, 2, 4, 5].forEach((n, i) => this.tone(SCALE[n]! / 2, SCALE[n]! / 2, 0.9, 'triangle', 0.2, i * 0.1));
    this.hiss(0.8, 300, 1200, 0.25);
  }
  star(nth: number): void {
    const note = SCALE[nth * 2]!;
    this.tone(note, note, 0.4, 'triangle', 0.18);
  }
  undo(): void {
    this.tone(320, 440, 0.08, 'sine', 0.15);
  }
  click(): void {
    this.tone(660, 520, 0.05, 'sine', 0.12);
  }

  private tone(from: number, to: number, seconds: number, type: OscillatorType, volume: number, delay = 0): void {
    if (!this.ctx || !this.out || this.isMuted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
    osc.connect(this.envelope(start, seconds, volume));
    osc.start(start);
    osc.stop(start + seconds);
  }

  /** Filtered noise whose pitch glides from one frequency to another. */
  private hiss(seconds: number, from: number, to: number, volume: number, delay = 0): void {
    if (!this.ctx || !this.out || this.isMuted) return;
    const start = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
    source.connect(filter).connect(this.envelope(start, seconds, volume));
    source.start(start, Math.random());
    source.stop(start + seconds);
  }

  private envelope(start: number, seconds: number, volume: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, seconds / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    gain.connect(this.out!);
    return gain;
  }

  /** A quiet wind loop: low-passed noise with a slow swell. */
  private startWind(): void {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.11;
    const depth = ctx.createGain();
    depth.gain.value = 0.03;
    swell.connect(depth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(this.out!);
    source.start();
    swell.start();
  }
}
