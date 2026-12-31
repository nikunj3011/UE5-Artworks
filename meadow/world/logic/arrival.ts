/** How the wave of the reveal brings things in. It gathers speed on its way out; see `wakeAge` in game/src/field/wave.ts. */
export function secondsSinceWave(wave: number, distance: number): number {
  if (wave < 0) return -1;
  return wave - 2.9 * (1 - Math.exp(-distance / 26));
}

/** From 0 to 1 with a small overshoot, for things that spring out of the ground. */
export function sprung(seconds: number): number {
  if (seconds <= 0) return 0;
  if (seconds > 3) return 1;
  return 1 - Math.exp(-4.6 * seconds) * Math.cos(7.6 * seconds);
}
