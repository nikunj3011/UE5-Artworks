import type { FeatherLevel } from './types';

/** A spot on a rail and the way it runs there, 1 long. */
export interface Spot {
  x: number; y: number; z: number;
  alongX: number; alongY: number; alongZ: number;
}

/** Metres between two spots that are worked out in advance. */
const STEP = 0.2;

/** A rail that bends smoothly through its points. */
export class Rail {
  readonly long: number;
  private readonly spots: Spot[] = [];

  constructor(points: [number, number, number][]) {
    // A curve through every point, cut into short pieces, and then walked in even steps.
    const fine: [number, number, number][] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        fine.push([0, 1, 2].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)) as [number, number, number]);
      }
    }
    fine.push(points[points.length - 1]);
    let gone = 0;
    let next = 0;
    for (let i = 0; i < fine.length - 1; i++) {
      const [a, b] = [fine[i], fine[i + 1]];
      const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      for (; far > 0 && next <= gone + far; next += STEP) {
        const t = (next - gone) / far;
        this.spots.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, alongX: (b[0] - a[0]) / far, alongY: (b[1] - a[1]) / far, alongZ: (b[2] - a[2]) / far });
      }
      gone += far;
    }
    this.long = (this.spots.length - 1) * STEP;
  }

  /** The spot so many metres from its beginning. */
  at(metres: number): Spot {
    const k = Math.max(0, Math.min(this.spots.length - 1.001, metres / STEP));
    const i = Math.floor(k);
    const [a, b] = [this.spots[i], this.spots[i + 1]];
    const mixed = (key: keyof Spot) => a[key] + (b[key] - a[key]) * (k - i);
    return { x: mixed('x'), y: mixed('y'), z: mixed('z'), alongX: mixed('alongX'), alongY: mixed('alongY'), alongZ: mixed('alongZ') };
  }

  /** Where it is nearest to a place, seen from above, among the spots between two heights: metres from its beginning, and how far off that is. */
  nearest(x: number, z: number, low: number, high: number): { metres: number; off: number } {
    let metres = -1;
    let off = Infinity;
    this.spots.forEach((spot, i) => {
      if (spot.y < low || spot.y > high) return;
      const far = Math.hypot(spot.x - x, spot.z - z);
      if (far < off) {
        off = far;
        metres = i * STEP;
      }
    });
    return { metres, off };
  }
}

/** Rides along the rails: jump onto one, and it carries on by itself until its end or the next jump. */
export class Rider {
  readonly rails: Rail[];
  /** Where the feet are while they ride. */
  spot: Spot | undefined;
  /** Metres a second. */
  speed = 0;
  /** 1 toward the end of the rail, -1 back to its beginning. */
  way = 1;
  private rail: Rail | undefined;
  private metres = 0;
  private rest = 0;
  private readonly rules: FeatherLevel['rails'];

  /** `rails`: those of another rider, to share them. */
  constructor(rules: FeatherLevel['rails'], rails?: Rail[]) {
    this.rules = rules;
    this.rails = rails ?? rules.lines.map((points) => new Rail(points));
  }

  get rides(): boolean {
    return this.rail !== undefined;
  }

  /** Gets on, if there is a rail under the feet. `goX`, `goZ`: which way they were moving or looking. */
  mount(x: number, feet: number, z: number, goX: number, goZ: number): boolean {
    if (this.rides || this.rest > 0) return false;
    for (const rail of this.rails) {
      const { metres, off } = rail.nearest(x, z, feet - 0.5, feet + 0.4);
      if (off > this.rules.catch) continue;
      this.rail = rail;
      this.metres = metres;
      this.spot = rail.at(metres);
      this.way = this.spot.alongX * goX + this.spot.alongZ * goZ >= 0 ? 1 : -1;
      // Close to an end there is only one way to go.
      if (metres < 3) this.way = 1;
      if (metres > rail.long - 3) this.way = -1;
      this.speed = this.rules.speed;
      return true;
    }
    return false;
  }

  /** The nearest spot of any rail, seen from above, between two heights and no farther than `reach`. None right after leaving one. */
  find(x: number, z: number, low: number, high: number, reach: number): Spot | undefined {
    if (this.rides || this.rest > 0) return undefined;
    let best: Spot | undefined;
    let least = reach;
    for (const rail of this.rails) {
      const { metres, off } = rail.nearest(x, z, low, high);
      if (off >= least) continue;
      least = off;
      best = rail.at(metres);
    }
    return best;
  }

  /** Faster for a while. */
  boost(): void {
    this.speed = Math.min(this.rules.fastest, this.speed + this.rules.boost);
  }

  leave(): void {
    this.rail = this.spot = undefined;
    // So that one does not land on it again at once.
    this.rest = 0.3;
  }

  /** Says whether the end of the rail was reached in this update; `spot` is then the last one. */
  update(dt: number): boolean {
    this.rest = Math.max(0, this.rest - dt);
    if (!this.rail || !this.spot) return false;
    // Downhill it gathers speed, uphill it loses some, but it never stands still.
    this.speed += -this.spot.alongY * this.way * this.rules.slope * dt;
    this.speed += (this.rules.speed - this.speed) * Math.min(1, dt * 0.6);
    this.speed = Math.max(this.rules.speed * 0.8, Math.min(this.rules.fastest, this.speed));
    this.metres += this.way * this.speed * dt;
    this.spot = this.rail.at(this.metres);
    return this.metres <= 0 || this.metres >= this.rail.long;
  }
}
