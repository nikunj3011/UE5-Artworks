import type { Prop } from './types';

/** How far from the middle of a prop its side is, for feet this many metres above its foot. 0 where one passes over it. */
export function sideOf({ solid = 0, height, eaves = height }: Prop, above: number): number {
  if (above >= height) return 0;
  // Up its roof it gets narrower, so whoever lands on it slides off.
  return above <= eaves ? solid : (solid * (height - above)) / (height - eaves);
}
