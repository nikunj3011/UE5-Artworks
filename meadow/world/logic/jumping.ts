import type { FeatherLevel, Platform } from './types';

/** How far up a step may be to be walked, and how tall the visitor is. */
const STEP = 0.32;
const TALL = 1.75;
/** A jump still counts this many seconds after the edge, or before the ground. */
const KIND = 0.12;

/** How far down a platform goes below its top. */
export const depthOf = ({ r }: Platform): number => r * 0.75;

/** The visitor's feet: jumping, falling, landing on the ground or on a platform, and being thrown up by some of them. */
export class Jumper {
  /** Height of the feet, in the same metres as the ground. */
  feet = 0;
  /** How fast they landed in this update, metres a second, or 0; and whether a platform threw them up. */
  landed = 0;
  thrown = false;
  /** The platform they float above, if any. */
  floats: Platform | undefined;
  private clock = 0;
  /** Seconds in which a platform does not catch them, after a jump out of its column. */
  private free = 0;
  private speed = 0;
  /** Whether they stand on something. */
  stands = true;
  private late = 0;
  private early = 0;
  private readonly rules: FeatherLevel['jump'];

  constructor(rules: FeatherLevel['jump']) {
    this.rules = rules;
  }

  /** Stand here at once. */
  stand(feet: number): void {
    this.feet = feet;
    this.speed = this.late = this.early = this.landed = 0;
    this.stands = true;
    this.thrown = false;
    this.floats = undefined;
    this.free = 0;
  }

  /** Metres a second upward, below 0 while they fall. */
  get rising(): number {
    return this.speed;
  }

  /** Off into the air from here, `height` metres up at the most. */
  leap(height: number): void {
    this.leave(Math.max(0, height));
    this.thrown = false;
  }

  /** Thrown into the air, or down, at so many metres a second. */
  hurl(speed: number): void {
    this.leave(0);
    this.speed = speed;
    this.floats = undefined;
    this.free = 0.4;
  }

  /** `x`, `z`: where the visitor is. `wants`: they have just asked to jump. `hangs`: a dash keeps them from falling. `sinks`: they fly, and go down this fast. */
  update(dt: number, x: number, z: number, ground: number, wants: boolean, hangs = false, sinks?: number): void {
    const { height, gravity, platforms } = this.rules;
    const step = Math.min(dt, 0.05);
    this.landed = 0;
    this.thrown = false;
    this.early = wants ? KIND : Math.max(0, this.early - step);
    this.late = this.stands ? KIND : Math.max(0, this.late - step);
    this.free = Math.max(0, this.free - step);
    this.clock += step;

    // Whoever flies goes where they like, also through the column.
    this.floats = sinks !== undefined || this.free > 0 ? undefined : platforms.find((platform) => platform.float !== undefined
      && Math.hypot(platform.x - x, platform.z - z) < platform.r && this.feet >= platform.y - STEP && this.feet <= platform.y + platform.float + 1.2);
    if (this.floats?.float !== undefined) {
      if (this.early > 0) {
        this.leave(height * 1.6);
        this.free = 0.7;
        this.floats = undefined;
      } else {
        // It draws them softly to their height, and they bob there.
        const { y, float } = this.floats;
        const { bob, bobSeconds } = this.rules;
        const pace = (Math.PI * 2) / bobSeconds;
        const goal = y + float + bob * Math.sin(this.clock * pace);
        const wanted = Math.max(-4, Math.min(4.2, (goal - this.feet) * 1.5 + bob * pace * Math.cos(this.clock * pace)));
        this.speed += (wanted - this.speed) * (1 - Math.exp(-3.2 * step));
        this.feet = Math.max(y, this.feet + this.speed * step);
        this.stands = false;
        return;
      }
    }

    let floor = ground;
    let on: Platform | undefined;
    let roof = Infinity;
    for (const platform of platforms) {
      const far = Math.hypot(platform.x - x, platform.z - z);
      if (far < platform.r + 0.15 && this.feet >= platform.y - STEP && platform.y > floor) {
        floor = platform.y;
        on = platform;
      }
      const under = platform.y - depthOf(platform);
      if (far < platform.r * 0.8 && this.feet + TALL <= under) roof = Math.min(roof, under);
    }

    if (this.early > 0 && this.late > 0 && !(this.stands && on?.bounce)) {
      this.leave(height);
    } else if (this.stands) {
      if (this.feet - floor > STEP) this.stands = false;
      else {
        this.feet = floor;
        if (on?.bounce) this.throwUp(on.bounce);
      }
    }
    if (this.stands) return;

    if (sinks !== undefined) this.speed += (-sinks - this.speed) * (1 - Math.exp(-3 * step));
    else this.speed = hangs && this.speed <= 0 ? 0 : this.speed - gravity * step;
    let next = this.feet + this.speed * step;
    if (this.speed > 0 && next + TALL > roof) {
      this.speed = 0;
      next = this.feet;
    }
    if (this.speed <= 0 && next <= floor) {
      this.landed = -this.speed;
      this.speed = 0;
      this.stands = true;
      next = floor;
      if (on?.bounce) this.throwUp(on.bounce);
    }
    this.feet = next;
  }

  /** Whether a platform is a wall at this height, or can be walked under or stepped on. */
  blocks(platform: Platform): boolean {
    return this.feet < platform.y - STEP && this.feet + TALL > platform.y - depthOf(platform);
  }

  private leave(height: number): void {
    this.speed = Math.sqrt(2 * this.rules.gravity * height);
    this.stands = false;
    this.early = this.late = 0;
  }

  private throwUp(height: number): void {
    this.leave(height);
    this.thrown = true;
  }
}
