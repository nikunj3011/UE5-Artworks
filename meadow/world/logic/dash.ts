import type { FeatherLevel } from './types';

/** A short burst of speed along the ground or through the air. In the air there are only so many before one has to land. */
export class Dash {
  /** The way it goes, x and z, 1 long. */
  x = 0;
  z = 0;
  private t = -1;
  private rest = 0;
  private airborne: number;
  private readonly rules: FeatherLevel['dash'];

  constructor(rules: FeatherLevel['dash']) {
    this.rules = rules;
    this.airborne = rules.inAir;
  }

  get busy(): boolean {
    return this.t >= 0;
  }

  /** How much of it there is just now, 0 to 1: all at once, and gone softly. */
  get much(): number {
    if (this.t < 0) return 0;
    const left = 1 - Math.max(0, this.t - this.rules.seconds) / this.rules.fade;
    return left * left;
  }

  stop(): void {
    this.t = -1;
    this.rest = 0;
    this.airborne = this.rules.inAir;
  }

  /** Says whether it could begin. `x`, `z`: which way, any length. */
  start(x: number, z: number, stands: boolean): boolean {
    const long = Math.hypot(x, z);
    if (long < 0.001 || this.rest > 0 || (!stands && this.airborne <= 0)) return false;
    if (!stands) this.airborne -= 1;
    this.x = x / long;
    this.z = z / long;
    this.t = 0;
    this.rest = stands ? this.rules.rest : this.rules.restInAir;
    return true;
  }

  /** `stands`: on the ground or on a platform. That gives back the ones for the air, and so does being thrown up. */
  update(dt: number, stands: boolean): void {
    this.rest = Math.max(0, this.rest - dt);
    if (stands) this.airborne = this.rules.inAir;
    if (this.t < 0) return;
    this.t += dt;
    if (this.t >= this.rules.seconds + this.rules.fade) this.t = -1;
  }
}
