import type { FeatherLevel } from './types';

/** Half the height of a visitor: a cube looks at the middle of the body. */
const MIDDLE = 0.9;

export interface Push {
  /** Which cube, by its place in the list. */
  cube: number;
  /** Metres a second. */
  x: number; y: number; z: number;
}

/** Cubes that let nobody near: whoever comes close, from whichever side, is thrown back the way they came. */
export class Cubes {
  private rest = 0;
  private readonly rules: FeatherLevel['cubes'];

  constructor(rules: FeatherLevel['cubes']) {
    this.rules = rules;
  }

  /** `feet`: the height of the visitor's feet. Gives the push, in the one update in which it happens. */
  update(dt: number, x: number, feet: number, z: number): Push | undefined {
    this.rest = Math.max(0, this.rest - dt);
    if (this.rest > 0) return undefined;
    const { at, near, push, lift } = this.rules;
    for (let cube = 0; cube < at.length; cube++) {
      const offX = x - at[cube][0];
      const offY = feet + MIDDLE - at[cube][1];
      const offZ = z - at[cube][2];
      const far = Math.hypot(offX, offY, offZ);
      if (far >= near) continue;
      this.rest = 0.3;
      // Straight up for whoever stands in the very middle.
      const [toX, toY, toZ] = far < 0.01 ? [0, 1, 0] : [offX / far, offY / far, offZ / far];
      // From the side it also lifts them a little, so that they fly and do not stumble. From below it presses them down.
      return { cube, x: toX * push, y: toY * push * 0.8 + (toY > -0.5 ? lift : 0), z: toZ * push };
    }
    return undefined;
  }
}
