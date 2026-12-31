import type { Campfire } from './types';

/** How strongly the fire burns at a moment: about 1, rising and falling without ever repeating visibly. */
export function strengthAt(seconds: number, flicker: number, seed: number): number {
  const s = seed * 40;
  const slow = Math.sin(seconds * 2.3 + s) * 0.45;
  const quick = Math.sin(seconds * 7.1 + s * 2.1) * 0.35;
  const nervous = Math.sin(seconds * 15.7 + s * 3.7) * 0.2;
  return 1 + flicker * (slow + quick + nervous);
}

export interface Spark {
  x: number;
  y: number;
  z: number;
  size: number;
  /** 1 as it leaves the fire, 0 when it has gone out. */
  heat: number;
}

const part = (value: number) => value - Math.floor(value);

/** Where spark number `index` is, measured from the foot of the fire. Each rises, drifts, goes out and starts again. */
export function sparkAt(index: number, seconds: number, settings: Campfire['sparks'], out: Spark): Spark {
  const own = part(index * 0.618034 + 0.17);
  const life = settings.seconds * (0.65 + 0.7 * part(index * 0.7548777));
  const turns = seconds / life + own;
  const age = part(turns);
  // Another way up each time.
  const way = part(Math.floor(turns) * 0.3819 + own * 7.3) * Math.PI * 2;
  const wander = Math.sin(age * 9 + own * 30) * 0.12;
  const reach = settings.spread * (0.15 + age * 0.85);
  out.x = Math.cos(way) * reach + wander;
  out.z = Math.sin(way) * reach + wander * 0.6;
  out.y = 0.35 + settings.rise * age * (1.3 - 0.3 * age);
  out.heat = Math.min(1, age * 8) * (1 - age) ** 0.7;
  out.size = settings.size * (0.6 + 0.8 * own) * out.heat;
  return out;
}
