import type { DaytimeSettings, Hour } from './types';

type Numbers = 'disc' | 'shadow' | 'stars' | 'moon' | 'fire' | 'level';
type Triples = 'toward' | 'tint' | 'shade' | 'haze' | 'mist' | 'zenith' | 'middle' | 'day' | 'beam' | 'discColor';
const NUMBERS: Numbers[] = ['disc', 'shadow', 'stars', 'moon', 'fire', 'level'];
const TRIPLES: Triples[] = ['toward', 'tint', 'shade', 'haze', 'mist', 'zenith', 'middle', 'day', 'beam', 'discColor'];

/** The light at an hour from 0 to 24, mixed from the two entries of the table on either side of it. */
export function lightAt(hour: number, table: Hour[]): Hour {
  // The table begins before dawn and runs on past midnight.
  const at = hour < table[0].hour ? hour + 24 : hour;
  let next = table.findIndex((entry) => entry.hour > at);
  let from: Hour;
  let to: Hour;
  if (next === -1) {
    from = table[table.length - 1];
    to = { ...table[0], hour: table[0].hour + 24 };
  } else {
    next = Math.max(1, next);
    from = table[next - 1];
    to = table[next];
  }
  const t = Math.max(0, Math.min(1, (at - from.hour) / (to.hour - from.hour)));
  const out = { ...from, hour };
  for (const key of NUMBERS) out[key] = from[key] + (to[key] - from[key]) * t;
  for (const key of TRIPLES) out[key] = [0, 1, 2].map((i) => from[key][i] + (to[key][i] - from[key][i]) * t) as [number, number, number];
  return out;
}

/** The clock of the meadow. Time only ever runs forward: from day to night it passes through the sunset. */
export class DayRun {
  hour: number;
  private from: number;
  private to: number;
  private since = 0;
  private passing = false;
  private readonly settings: DaytimeSettings;

  constructor(settings: DaytimeSettings) {
    this.settings = settings;
    this.hour = this.from = this.to = settings.kinds.day.hour ?? 12;
  }

  turnTo(kind: string): void {
    const { hour } = this.settings.kinds[kind];
    this.passing = hour === null;
    this.from = this.hour;
    this.to = hour === null ? this.hour : hour < this.hour - 0.001 ? hour + 24 : hour;
    this.since = 0;
  }

  /** Noon at once. What was to come starts anew. */
  restart(kind: string): void {
    this.hour = this.settings.kinds.day.hour ?? 12;
    this.turnTo(kind);
  }

  update(dt: number): Hour {
    const { change, hours } = this.settings;
    if (this.passing) {
      this.hour = (this.hour + (dt * 24) / (change.minutesForWholeDay * 60)) % 24;
    } else {
      this.since += dt;
      const t = Math.min(1, this.since / change.seconds);
      this.hour = (this.from + (this.to - this.from) * t * t * (3 - 2 * t)) % 24;
    }
    return lightAt(this.hour, hours);
  }
}

/** One of the kinds, the likelier ones more often. */
export function pickHour(settings: DaytimeSettings, chance: number): string {
  const kinds = Object.entries(settings.kinds);
  let left = chance * kinds.reduce((sum, [, kind]) => sum + kind.chance, 0);
  for (const [name, kind] of kinds) {
    left -= kind.chance;
    if (left < 0) return name;
  }
  return kinds[0][0];
}
