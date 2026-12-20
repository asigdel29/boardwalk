// Plays the piece of the moment, quietly, with square waves. It comes and goes, with silence between two pieces.
import { on } from './flags';
import { SCORES } from './score';
import type { Mood, Note } from './score';
import type { Sound } from './sound';
import { recall, remember } from './store';

/** Loudness of one note next to the other sounds. */
const LOUD = 0.028;

/** Seconds for which the notes are ready before their time, for which a new mood must stay, and in which a piece fades. */
const AHEAD = 0.25;
const STEADY = 2;
const FADE = 1.5;

/** Seconds from the start of a mood to its first note. */
const PAUSE = 2;

/** Music that the page plays from notes. Each mood of the game has its own piece. */
export class Music {
  /** True if the player wants music. */
  private wanted = recall('music', true);
  /** Mood of the piece that plays. */
  private mood: Mood | null = null;
  /** Output of the present piece. */
  private bus: GainNode | null = null;
  /** Next note, and the time at which the piece started. */
  private next = 0;
  private start = 0;
  /** Seconds for which the game has had a different mood. */
  private change = STEADY;

  constructor(private readonly sound: Sound) {}

  /** True if the player wants music, and the owner did not turn it off. */
  get on(): boolean {
    return this.wanted && on('music');
  }

  set on(wanted: boolean) {
    this.wanted = wanted;
    remember('music', wanted);
    if (!wanted) this.stop();
  }

  /** Prepares the notes of the next moment for a mood of the game. */
  step(mood: Mood, dt: number): void {
    const { context } = this.sound;
    if (!context || !this.on) return;
    this.change = mood === this.mood ? 0 : this.change + dt;
    if (this.change >= STEADY) this.begin(mood, context);
    if (!this.mood) return;
    const { notes, tick, length, rest } = SCORES[this.mood];
    for (;;) {
      const when = this.start + notes[this.next].at * tick;
      if (when > context.currentTime + AHEAD) return;
      // After a stop of the page, the notes of that time stay silent.
      if (when > context.currentTime - AHEAD) this.play(notes[this.next], when, context);
      this.next = (this.next + 1) % notes.length;
      if (this.next === 0) this.start += length * tick + rest;
    }
  }

  /** Changes to the piece of a mood. */
  private begin(mood: Mood, context: AudioContext): void {
    this.stop();
    this.mood = mood;
    this.next = 0;
    this.start = context.currentTime + PAUSE;
    // A small loudspeaker of 1988 has no very high sounds.
    const soft = new BiquadFilterNode(context, { type: 'lowpass', frequency: 2600 });
    this.bus = new GainNode(context, { gain: SCORES[mood].loud * LOUD });
    this.bus.connect(soft).connect(context.destination);
  }

  /** Lets the present piece fade. */
  private stop(): void {
    this.bus?.gain.setTargetAtTime(0, this.sound.context!.currentTime, FADE / 4);
    this.mood = null;
    this.change = STEADY;
  }

  /** Plays one note, which is loud at its start and then falls, as on a plucked string. */
  private play({ length, height }: Note, when: number, context: AudioContext): void {
    const end = when + length * SCORES[this.mood!].tick;
    const wave = new OscillatorNode(context, { type: 'square', frequency: 440 * 2 ** ((height - 69) / 12) });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(1, when + 0.012);
    gain.gain.setTargetAtTime(0.3, when + 0.012, 0.25);
    gain.gain.setTargetAtTime(0, end - 0.03, 0.02);
    wave.connect(gain).connect(this.bus!);
    wave.start(when);
    wave.stop(end + 0.1);
  }
}
