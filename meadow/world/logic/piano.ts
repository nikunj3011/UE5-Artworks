import type { FeatherLevel, FeatherStage } from './types';

/** A note at the moment it is struck. */
export interface Note {
  /** Which sound to play, how fast, and how loud, 0 to 1. */
  sound: number;
  rate: number;
  loud: number;
  /** 0 for the lowest note of the songs, 1 for the highest. */
  pitch: number;
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** `C4` or `G#3` as a number of half tones; A4 is 69. */
export function halfTones(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`${name} is not a note`);
  return STEPS[letter] + (sharp ? 1 : 0) + (Number(octave) + 1) * 12;
}
/** The notes that the three sounds were made at: A2, A3 and A4. */
const MADE = [45, 57, 69];

/** Plays the songs of the feather level, one before the tornado is gone and one after. Each goes round and round. */
export class Piano {
  private song: 'before' | 'after' = 'before';
  private beat = 0;
  private readonly settings: FeatherLevel['piano'];
  private readonly lowest: number;
  private readonly span: number;

  constructor(settings: FeatherLevel['piano']) {
    this.settings = settings;
    const all = [...settings.before.notes, ...settings.after.notes].map(([, name]) => halfTones(name));
    this.lowest = Math.min(...all);
    this.span = Math.max(1, Math.max(...all) - this.lowest);
  }

  restart(): void {
    this.song = 'before';
    // A breath before the first note.
    this.beat = -this.settings.wait;
  }

  /** The notes that are struck in this update. */
  update(dt: number, stage: FeatherStage['kind']): Note[] {
    const wanted = stage === 'after' ? 'after' : 'before';
    if (wanted !== this.song) {
      this.song = wanted;
      this.beat = -this.settings.wait;
    }
    const { beats, notes } = this.settings[this.song];
    const from = this.beat;
    const to = from + (dt * this.settings.beatsPerMinute) / 60;
    const struck = notes.filter(([at]) => (at >= from && at < to) || (at + beats >= from && at + beats < to));
    this.beat = to >= beats ? to - beats : to;
    const loud = this.settings.loud[stage];
    return struck.map(([, name, strength]) => {
      const tone = halfTones(name);
      const sound = MADE.reduce((best, made, i) => (Math.abs(made - tone) < Math.abs(MADE[best] - tone) ? i : best), 0);
      return { sound, rate: 2 ** ((tone - MADE[sound]) / 12), loud: strength * loud, pitch: (tone - this.lowest) / this.span };
    });
  }
}
