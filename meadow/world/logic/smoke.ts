import type { Smoke } from './types';

export interface Puff {
  x: number;
  y: number;
  z: number;
  size: number;
  /** How much of it is seen, 0 to 1. */
  thick: number;
  /** 0 as it leaves the chimney, 1 when it is gone. */
  age: number;
}

/** The way the meadow's wind blows, as in the shader that bends its grass. */
const WIND = { x: 0.93, z: 0.37 };
const part = (value: number) => value - Math.floor(value);

/** Where puff number `index` is, in metres from the mouth of the chimney. Each swells, slows as it rises, is carried off by the wind and starts again. `wind`: 1 is a breeze. */
export function puffAt(index: number, seconds: number, { count, seconds: life, rise, drift, size: [small, large] }: Smoke, wind: number, out: Puff): Puff {
  const own = part(index * 0.618034 + 0.31);
  const age = part(seconds / life + index / count);
  // The whole column sways, and every puff wanders a little of its own.
  const sway = Math.sin((seconds - age * life) * 0.7) * 0.35 * age;
  const wander = (own - 0.5) * 0.7 * age;
  const carried = drift * wind * age ** 1.6;
  out.age = age;
  out.x = WIND.x * carried - WIND.z * (sway + wander);
  out.z = WIND.z * carried + WIND.x * (sway + wander);
  out.y = rise * (1 - (1 - age) ** 1.5) * (0.92 + 0.16 * own);
  out.size = (small + (large - small) * age ** 0.75) * (0.8 + 0.4 * own);
  out.thick = Math.min(1, age * 9) * (1 - age) ** 1.3;
  return out;
}
