import type { FeatherLevel } from './types';

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** The sword arm at a moment: how far it is up in view, how much it is in a slash, and where in it, from -1, raised, to 1, cut through. */
export interface Hold {
  up: number;
  slash: number;
  swing: number;
  /** Which way this slash runs, in radians: 0 is from up on the right down to the left, and it turns counter-clockwise from there. */
  angle: number;
}

/** The katana: in the ground until it is taken, then in the hand. A slash sends a blade of air ahead. */
export class Katana {
  readonly hold: Hold = { up: 0, slash: 0, swing: -1, angle: 0 };
  taken = false;
  /** True on the one update in which the blade of air sets off. */
  released = false;
  private t = -1;
  private readonly settings: FeatherLevel['katana'];

  constructor(settings: FeatherLevel['katana']) {
    this.settings = settings;
  }

  get busy(): boolean {
    return this.t >= 0;
  }

  take(): void {
    this.taken = true;
  }

  /** Back into the ground. */
  drop(): void {
    this.taken = this.released = false;
    this.t = -1;
    Object.assign(this.hold, { up: 0, slash: 0, swing: -1 });
  }

  /** `chance`, 0 to 1, picks the direction. No two slashes in a row run nearly the same way. */
  slash(chance: number): void {
    // It has to be up in view first.
    if (!this.taken || this.busy || this.hold.up <= 0.85) return;
    this.t = 0;
    this.hold.angle = (this.hold.angle + Math.PI * (1 / 3 + (4 / 3) * chance)) % (Math.PI * 2);
  }

  update(dt: number): void {
    const { windUp, strike, hold, back } = this.settings;
    const arm = this.hold;
    arm.up += ((this.taken ? 1 : 0) - arm.up) * (1 - Math.exp(-dt * 8));
    this.released = false;
    if (!this.busy) return;
    const before = this.t;
    this.t += dt;
    const { t } = this;
    // The air is cut when the blade is halfway through.
    const cut = windUp + strike * 0.5;
    this.released = before < cut && t >= cut;
    const home = smooth((t - windUp - strike - hold) / back);
    arm.slash = smooth(t / windUp) * (1 - home);
    arm.swing = -1 + 2 * smooth((t - windUp) / strike);
    if (home >= 1) {
      this.t = -1;
      arm.slash = 0;
      arm.swing = -1;
    }
  }
}

/** A blade of air on its way. `far` is how many metres it has flown. */
export class AirBlade {
  far = -1;
  /** Where it meets the tornado, or -1 if it passes it by. */
  private meets = -1;
  private readonly settings: FeatherLevel['katana'];

  constructor(settings: FeatherLevel['katana']) {
    this.settings = settings;
  }

  get flying(): boolean {
    return this.far >= 0;
  }

  stop(): void {
    this.far = -1;
  }

  /** `meets` comes from `cutsAt`. */
  start(meets: number): void {
    this.far = 0;
    this.meets = meets;
  }

  /** Says whether it cut the tornado in this very update. */
  update(dt: number): boolean {
    if (!this.flying) return false;
    this.far += this.settings.speed * dt;
    if (this.meets >= 0 && this.far >= this.meets) {
      this.stop();
      return true;
    }
    if (this.far > this.settings.range * 1.5) this.stop();
    return false;
  }
}

/** How many metres from here a slash that way (x and z, any length) meets the side of the tornado; -1 if it does not. */
export function cutsAt(from: { x: number; z: number }, look: { x: number; z: number }, level: FeatherLevel): number {
  const { at, foot } = level.tornado;
  const long = Math.hypot(look.x, look.z);
  if (long < 0.001) return -1;
  const x = at[0] - from.x;
  const z = at[1] - from.z;
  const ahead = (x * look.x + z * look.z) / long;
  const aside = Math.abs(x * look.z - z * look.x) / long;
  if (ahead <= 0 || Math.hypot(x, z) > level.katana.range || aside > level.katana.wide * 0.7 + foot) return -1;
  return Math.max(0.5, ahead - foot);
}
