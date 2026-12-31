import type { WeatherSettings } from './types';

export interface Strike {
  index: number;
  /** Seconds since it struck. */
  age: number;
  /** Degrees to the right of straight ahead (-z), and metres from the middle of the meadow. */
  way: number;
  distance: number;
  /** Whether it strikes the ground in sight, or only lights the clouds. */
  bolt: boolean;
}

/** Repeatable numbers from 0 to 1. */
function dice(a: number, b: number): number {
  let t = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Decides when and where lightning strikes. */
export class Lightning {
  /** The latest strike, or none yet. */
  strike: Strike | null = null;
  private turns = 0;
  private readonly settings: WeatherSettings['lightning'];
  constructor(settings: WeatherSettings['lightning']) {
    this.settings = settings;
  }

  /** `facing`: degrees to the right of straight ahead that the visitor looks, so that they get to see it. True on the frame it strikes. */
  update(dt: number, perMinute: number, facing: number): boolean {
    if (this.strike) this.strike.age += dt;
    this.turns += (perMinute / 60) * dt;
    const index = Math.floor(this.turns);
    if (this.strike?.index === index || this.turns - index < 0.1 + 0.6 * dice(index, 1)) return false;
    // At least a second and a half apart, so that the sky never flickers.
    if (this.strike && this.strike.age < 1.5) return false;
    const { near, far, spread, sheet } = this.settings;
    const bolt = dice(index, 2) >= sheet;
    const distance = near + (far - near) * dice(index, 4) + (bolt ? 0 : 400 + 700 * dice(index, 5));
    this.strike = { index, age: 0, way: facing + (dice(index, 3) * 2 - 1) * spread, distance, bolt };
    return true;
  }
}

/** How bright the sky is, 0 to 1. It lights up once and trembles once more; never faster, for the sake of people whom flicker harms. */
export function flashAt(age: number): number {
  return Math.min(1, age / 0.03) * Math.exp(-age * 5.5) + 0.45 * Math.exp(-(((age - 0.42) / 0.07) ** 2));
}

/** Seconds from the flash to the thunder, and how loud it is. Sound covers 343 metres a second. */
export function thunderOf(strike: Strike): { after: number; loud: number } {
  return { after: strike.distance / 343, loud: Math.min(1, 160 / strike.distance) };
}

/** x0, y0, x1, y1 and width of one piece of a bolt, in metres: x to the side, y up from where it strikes. */
export type Piece = [number, number, number, number, number];

/** The shape of a bolt `height` metres tall: a jagged trunk and a few forks. */
export function boltShape(index: number, height: number): Piece[] {
  const pieces: Piece[] = [];
  let roll = 10;
  const next = () => dice(index, roll++);
  const line = (x0: number, y0: number, x1: number, y1: number, width: number, steps: number, rough: number): [number, number][] => {
    let points: [number, number][] = [[x0, y0], [x1, y1]];
    for (let i = 0; i < steps; i++) {
      const finer: [number, number][] = [points[0]];
      for (let k = 1; k < points.length; k++) {
        const [ax, ay] = points[k - 1];
        const [bx, by] = points[k];
        const off = (next() - 0.5) * rough * Math.hypot(bx - ax, by - ay);
        finer.push([(ax + bx) / 2 + off, (ay + by) / 2 + off * 0.25], points[k]);
      }
      points = finer;
    }
    for (let k = 1; k < points.length; k++) {
      const thin = 1 - 0.75 * (k / points.length) * (width < 1 ? 1 : 0.35);
      pieces.push([points[k - 1][0], points[k - 1][1], points[k][0], points[k][1], width * thin]);
    }
    return points;
  };
  const trunk = line((next() - 0.5) * height * 0.45, height, 0, 0, 1, 5, 0.55);
  for (let i = 0; i < 5; i++) {
    const [x, y] = trunk[4 + Math.floor(next() * 20)];
    const side = next() < 0.5 ? -1 : 1;
    const long = height * (0.12 + 0.2 * next()) * (0.4 + (0.6 * y) / height);
    line(x, y, x + side * long * (0.5 + 0.5 * next()), Math.max(2, y - long), 0.42, 3, 0.6);
  }
  return pieces;
}
