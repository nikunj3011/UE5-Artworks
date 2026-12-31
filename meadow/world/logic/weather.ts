import type { Weather, WeatherSettings } from './types';

/** The weather at a moment. Colours are linear light, red, green and blue. */
export interface Climate {
  clouds: number; fog: number; wind: number; rain: number; snow: number; leaves: number; strikes: number; tornado: number; rainbow: number;
  /** How wet the ground is and how much snow lies, 0 to 1. Both follow the sky slowly. */
  wet: number; lying: number;
  light: number[]; air: number[]; dark: number[]; pale: number[];
}

const NUMBERS = ['clouds', 'fog', 'wind', 'rain', 'snow', 'leaves', 'strikes', 'tornado', 'rainbow'] as const;
const COLOURS = ['light', 'air', 'dark', 'pale'] as const;

/** `#RRGGBB` as linear light. */
export function linear(web: string): number[] {
  return [1, 3, 5].map((at) => {
    const value = parseInt(web.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
}

function goal(type: Weather): Climate {
  const { clouds, fog, wind, rain, snow, leaves, strikes, tornado, rainbow, wet, lying } = type;
  return { clouds, fog, wind, rain, snow, leaves, strikes, tornado, rainbow, wet, lying, light: linear(type.light), air: linear(type.air), dark: linear(type.roof[0]), pale: linear(type.roof[1]) };
}
const copy = (from: Climate): Climate => ({ ...from, light: [...from.light], air: [...from.air], dark: [...from.dark], pale: [...from.pale] });
const toward = (value: number, to: number, step: number) => (value < to ? Math.min(to, value + step) : Math.max(to, value - step));

/** Runs the weather: call `turnTo` for another kind and `update` once a frame, then read `now`. */
export class WeatherRun {
  readonly now: Climate;
  /** Seconds since this kind began to come in. */
  since = 0;
  private from: Climate;
  private to: Climate;
  private readonly settings: WeatherSettings;

  constructor(settings: WeatherSettings) {
    this.settings = settings;
    this.now = goal(settings.types.clear);
    this.from = copy(this.now);
    this.to = copy(this.now);
  }

  turnTo(kind: string): void {
    this.from = copy(this.now);
    this.to = goal(this.settings.types[kind]);
    // A clear sky has no cloud of its own, so the clouds on their way in keep one colour, and those on their way out too.
    if (this.from.clouds <= 0) for (const key of COLOURS) this.from[key] = [...this.to[key]];
    if (this.to.clouds <= 0) for (const key of COLOURS) this.to[key] = [...this.from[key]];
    this.since = 0;
  }

  /** Clear sky and dry ground at once. What was to come starts anew. */
  restart(kind: string): void {
    Object.assign(this.now, goal(this.settings.types.clear));
    this.turnTo(kind);
  }

  update(dt: number): void {
    const { change } = this.settings;
    const { now, from, to } = this;
    this.since += dt;
    const t = Math.min(1, this.since / change.seconds);
    const eased = t * t * (3 - 2 * t);
    for (const key of NUMBERS) now[key] = from[key] + (to[key] - from[key]) * eased;
    for (const key of COLOURS) for (let i = 0; i < 3; i++) now[key][i] = from[key][i] + (to[key][i] - from[key][i]) * eased;
    // Rain has to fall before the ground is wet, and snow before it lies.
    if (t > 0.35) {
      now.wet = toward(now.wet, to.wet, dt / (to.wet > now.wet ? change.wetSeconds : change.drySeconds));
      now.lying = toward(now.lying, to.lying, dt / (to.lying > now.lying ? change.snowSeconds : change.meltSeconds));
    }
  }
}

/** One of the kinds, the likelier ones more often. */
export function pickWeather(settings: WeatherSettings, chance: number): string {
  const kinds = Object.entries(settings.types);
  let left = chance * kinds.reduce((sum, [, type]) => sum + type.chance, 0);
  for (const [kind, type] of kinds) {
    left -= type.chance;
    if (left < 0) return kind;
  }
  return kinds[0][0];
}
