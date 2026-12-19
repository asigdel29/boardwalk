// Sounds with one bit, like the picture: square waves and noise that the page makes itself, so there are no sound files.

import { recall, remember } from './store';

/** Loudness of everything. */
const LOUD = 0.35;

export class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private motor: { wave: OscillatorNode; gain: GainNode } | null = null;
  private wanted = recall('sound', true);

  /** True if the player wants to hear the game. */
  get on(): boolean {
    return this.wanted;
  }

  set on(wanted: boolean) {
    this.wanted = wanted;
    remember('sound', wanted);
    this.out?.gain.setTargetAtTime(wanted ? LOUD : 0, this.context!.currentTime, 0.02);
  }

  /** Opens the sound output, one time. */
  wake(): void {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.out = new GainNode(context, { gain: this.wanted ? LOUD : 0 });
    this.out.connect(context.destination);
    // Safari lets the sound run only from a touch or a key, and stops it again for a call or another app.
    const resume = (): void => void (context.state !== 'running' && context.resume().catch(() => {}));
    for (const type of ['touchend', 'click', 'keydown']) addEventListener(type, resume);
    // A page in the background is silent.
    document.addEventListener('visibilitychange', () => (document.hidden ? void context.suspend() : resume()));
  }

  /** Square wave that slides from one frequency to another, after a wait in seconds. */
  tone(from: number, to: number, seconds: number, loud: number, wait = 0): void {
    const { context } = this;
    if (!context || !this.wanted) return;
    const wave = new OscillatorNode(context, { type: 'square', frequency: from });
    wave.frequency.setValueAtTime(from, context.currentTime + wait);
    wave.frequency.exponentialRampToValueAtTime(to, context.currentTime + wait + seconds);
    this.play(wave, seconds, loud, wait);
  }

  /** Noise of samples that are only up or down; a low rate sounds dull and a high rate sounds sharp. */
  noise(seconds: number, loud: number, rate: number, wait = 0): void {
    const { context } = this;
    if (!context || !this.wanted) return;
    // A buffer may not have a rate below 3000 for each second, so each value stays for a number of samples.
    const stay = Math.max(1, Math.round(context.sampleRate / rate));
    const buffer = context.createBuffer(1, Math.ceil(seconds * context.sampleRate), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = i % stay ? samples[i - 1] : Math.sign(Math.random() - 0.5);
    this.play(new AudioBufferSourceNode(context, { buffer }), seconds, loud, wait);
  }

  /** Runs the motor of the bike at a speed in m/s, or stops it without one. */
  engine(speed: number | null): void {
    const { context, out } = this;
    if (!context || !out) return;
    if (speed === null) {
      this.motor?.wave.stop(context.currentTime + 0.1);
      this.motor?.gain.gain.setTargetAtTime(0, context.currentTime, 0.02);
      this.motor = null;
      return;
    }
    if (!this.motor) {
      this.motor = { wave: new OscillatorNode(context, { type: 'square' }), gain: new GainNode(context, { gain: 0 }) };
      this.motor.wave.connect(this.motor.gain).connect(out);
      this.motor.wave.start();
    }
    // Three gears: the pitch falls when the next one comes.
    const gear = Math.min(2, Math.floor(speed / 8));
    this.motor.wave.frequency.setTargetAtTime(34 + (speed - gear * 5.5) * 5, context.currentTime, 0.04);
    this.motor.gain.gain.setTargetAtTime(0.07 + speed * 0.002, context.currentTime, 0.05);
  }

  /** Plays a source after a wait in seconds, and lets it fade to nothing. */
  private play(source: AudioScheduledSourceNode, seconds: number, loud: number, wait: number): void {
    const { context, out } = this;
    const start = context!.currentTime + wait;
    const fade = new GainNode(context!, { gain: Math.max(loud, 0.001) });
    fade.gain.setValueAtTime(Math.max(loud, 0.001), start);
    fade.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(fade).connect(out!);
    source.start(start);
    source.stop(start + seconds);
  }
}
