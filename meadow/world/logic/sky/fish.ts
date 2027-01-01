import { between, chances, pick } from './chance';

/** A great fish of the air: its build, its colours and the round it swims. Every seed gives another. */
export interface FishPlan {
  length: number; tall: number; wide: number; nose: number; stem: number;
  tail: number; fork: number; back: number; fins: number;
  colors: [string, string, string]; pattern: 0 | 1 | 2 | 3; seed: number;
  round: { x: number; z: number; rx: number; rz: number; y: number; sway: number; speed: number; from: number };
}
const COATS: [string, string, string][] = [
  ['#ff8a3c', '#fff3df', '#d8442b'], ['#3fb6d3', '#e9fbff', '#1f5fa8'], ['#f7f1e3', '#fffdf6', '#f0592e'], ['#7f6fe0', '#ffd9ee', '#3a2f8f'],
  ['#ffcf4a', '#fff7d1', '#e2702b'], ['#2f8f86', '#d8ffe6', '#14505f'], ['#f27fa5', '#fff0f0', '#a83570'], ['#4b6fae', '#dfeaff', '#223a70'],
];
/** Number `i` of `all`: most are small, the last ones very large. */
export function planFish(seed: number, [short, long]: number[], i: number, all: number): FishPlan {
  const chance = chances(seed), flat = chance() < 0.2, length = short + (long - short) * (i / all) ** 1.6;
  const inner = i % 2 === 0, far = inner ? between(chance, 70, 230) : between(chance, 300, 470);
  return {
    length, tall: flat ? 0.14 : between(chance, 0.24, 0.5), wide: flat ? 0.46 : between(chance, 0.13, 0.26), nose: between(chance, 0.45, 0.95), stem: between(chance, 0.12, 0.3),
    tail: between(chance, 0.22, 0.42), fork: between(chance, 0.1, 0.8), back: between(chance, 0.08, 0.3), fins: between(chance, 0.16, 0.36),
    colors: COATS[(i + Math.floor(chance() * 2)) % COATS.length], pattern: pick(chance, [0, 1, 2, 3] as const), seed,
    // Inside the coast of the cat they stay above its ears.
    round: { x: between(chance, -40, 40), z: between(chance, -40, 40), rx: far, rz: far * between(chance, 0.75, 1.1), y: inner ? between(chance, 230, 430) : between(chance, 90, 380), sway: between(chance, 8, 26), speed: between(chance, 5, 11) * (chance() < 0.5 ? -1 : 1), from: chance() * 6.28 },
  };
}
export function swimAt({ round: r }: FishPlan, time: number): { x: number; y: number; z: number } {
  const a = r.from + (time * r.speed) / r.rx;
  return { x: r.x + Math.cos(a) * r.rx, y: r.y + Math.sin(a * 3 + r.from) * r.sway, z: r.z + Math.sin(a) * r.rz };
}
