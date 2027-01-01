import { catAt } from './cat';
import { between, type Chance } from './chance';

/** The swell: each wave has a direction, a length in metres, a height and a speed. The shader is given the same list. */
export const WAVES = [
  { x: 0.8, z: 0.6, long: 92, high: 1.05, fast: 9 },
  { x: -0.35, z: 0.94, long: 57, high: 0.62, fast: 7 },
  { x: 0.98, z: -0.2, long: 31, high: 0.34, fast: 5.4 },
  { x: -0.7, z: -0.71, long: 17, high: 0.17, fast: 4 },
];
/** The height of the water, which is calmer close to the shore. `coast` is how far off that is. */
export function waveAt(x: number, z: number, time: number, coast: number): number {
  let sum = 0;
  for (const { x: dx, z: dz, long, high, fast } of WAVES) sum += high * Math.sin(((x * dx + z * dz - fast * time) * Math.PI * 2) / long);
  return sum * (0.25 + 0.75 * Math.max(0, Math.min(1, coast / 50)));
}
export interface Rock { x: number; z: number; r: number }
export interface Lily { x: number; z: number; r: number; flower: boolean }

export class Sea {
  readonly rocks: Rock[] = [];
  readonly lilies: Lily[] = [];
  private readonly size: number;
  constructor(size: number, rocks: number, lilies: number, chance: Chance) {
    this.size = size;
    for (let tries = 0; this.rocks.length < rocks && tries < 2000; tries++) {
      const angle = chance() * Math.PI * 2, far = between(chance, size * 0.9, size * 2.1), r = between(chance, 9, 30);
      const x = Math.cos(angle) * far, z = Math.sin(angle) * far;
      if (this.coast(x, z) > r + 14) this.rocks.push({ x, z, r });
    }
    for (let tries = 0; this.lilies.length < lilies && tries < lilies * 30; tries++) {
      // Most gather round the rocks, the rest drift along the cat.
      const rock = this.rocks[Math.floor(chance() * this.rocks.length)], angle = chance() * Math.PI * 2;
      const by = chance() < 0.7 && rock ? { x: rock.x, z: rock.z, far: rock.r + between(chance, 4, 34) * chance() + 4 } : { x: 0, z: 0, far: between(chance, size * 0.8, size * 1.25) };
      const x = by.x + Math.cos(angle) * by.far, z = by.z + Math.sin(angle) * by.far, r = between(chance, 1.6, 6.2);
      if (this.coast(x, z) < r + 2 || this.lilies.some((other) => Math.hypot(other.x - x, other.z - z) < (other.r + r) * 0.92)) continue;
      this.lilies.push({ x, z, r, flower: chance() < 0.22 });
    }
  }
  /** Metres to the cat or the nearest rock, below 0 on them. */
  coast(x: number, z: number): number {
    let near = catAt(x / this.size, 0, z / this.size) * this.size;
    for (const rock of this.rocks) near = Math.min(near, Math.hypot(x - rock.x, z - rock.z) - rock.r);
    return near;
  }
}
