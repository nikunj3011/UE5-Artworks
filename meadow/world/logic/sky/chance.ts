export type Chance = () => number;
/** Random numbers from 0 to 1. The same seed always gives the same row. */
export function chances(seed: number): Chance {
  let state = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (chance: Chance, low: number, high: number): number => low + (high - low) * chance();
export const pick = <T>(chance: Chance, from: readonly T[]): T => from[Math.floor(chance() * from.length)];
export const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
/** Goes toward `to`, quickly at first. The same at any frame rate. */
export const damp = (v: number, to: number, rate: number, dt: number): number => to + (v - to) * Math.exp(-rate * dt);
