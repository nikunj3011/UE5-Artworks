import { clamp, damp } from './chance';

export interface VisitorSettings {
  fall: { speed: number; steer: number; run: number; gravity: number; jump: number; walk: number; walkRun: number; swim: number };
  jellyfish: { speed: number; run: number; rise: number; bob: number; bobSeconds: number };
  /** Flying by oneself: metres a second, and how quickly one gets there. */
  hero: { speed: number; run: number; grip: number };
  /** A dash on wings: metres a second, for how many seconds, how quickly one gets there, and the seconds until the next. */
  dash: { speed: number; seconds: number; grip: number; rest: number };
  /** Bouncing on a jellyfish: metres a second upward, how much more for each metre of its size, and how much more for each bounce in a row, at most so many times. */
  bounce: { up: number; perMetre: number; more: number; most: number };
  map: { edge: number; ceiling: number };
}
/** What the visitor wants: `x` and `z` the way across the world, at most 1 long, and `up` from -1 to 1. `aim` is the way ahead where the eye looks, up and down included, for flying like a hero. `ahead` is straight ahead of the eye, for a dash without steering. */
export interface Wish { x: number; z: number; up: number; runs: boolean; jump: boolean; jellyfish: boolean; fly: boolean; dash: boolean; aim: { x: number; y: number; z: number }; ahead: { x: number; y: number; z: number } }
/** The world around: the floor at or below a height, the skin of the cat, and the water. */
export interface Around {
  floor(x: number, y: number, z: number): { y: number; cat: boolean } | undefined;
  skin(x: number, z: number): number;
  water(x: number, z: number): number;
  keepOut(at: { x: number; y: number; z: number }, wide: number): void;
}
/** How deep the feet are when one swims. */
const DEEP = 1.05;
/** How high one's feet stay above the ground with the jellyfish under one. */
const OVER = 3;

/** Somebody who falls slowly, walks on roofs and on the cat, floats in the sea, and rides on a jellyfish. */
export class Visitor {
  readonly at = { x: 0, y: 0, z: 0 };
  readonly speed = { x: 0, y: 0, z: 0 };
  state: 'falls' | 'hangs' | 'soars' | 'stands' | 'swims' = 'falls';
  onCat = false;
  /** The lift and drop while riding, in metres, and how far the jellyfish has come, 0 to 1. */
  bob = 0;
  jelly = 0;
  /** Downward speed at the moment of landing in the last update, otherwise 0. */
  landed = 0;
  /** How many bells in a row they have bounced on without landing anywhere else. */
  row = 0;
  /** Seconds that are left of the dash, and until the next one is possible. */
  dashes = 0;
  rests = 0;
  private clock = 0;
  constructor(private readonly settings: VisitorSettings) {}

  put(x: number, y: number, z: number): void {
    Object.assign(this.at, { x, y, z });
    Object.assign(this.speed, { x: 0, y: -2, z: 0 });
    this.state = 'falls'; this.onCat = false; this.jelly = 0; this.bob = 0; this.dashes = 0; this.rests = 0;
  }

  /** Comes down on the bell of a jellyfish, `size` metres from its middle to its rim, and is thrown up again, higher each time in a row. True if so. */
  bounce(bell: { x: number; y: number; z: number }, size: number, dt: number): boolean {
    const { at, speed } = this, { up, perMetre, more, most } = this.settings.bounce, dx = at.x - bell.x, dz = at.z - bell.z, far = Math.hypot(dx, dz) / size;
    if (this.state !== 'falls' || speed.y >= 0 || far > 0.97) return false;
    const top = bell.y + size * (0.06 + 0.86 * Math.sqrt(1 - far * far));
    if (at.y > top || at.y < top - 1.2 + speed.y * dt) return false;
    at.y = top;
    speed.y = (up + perMetre * size) * (1 + more * Math.min(most, this.row++));
    // Off to the side a little, as the bell is round there.
    speed.x += (dx / size) * 5; speed.z += (dz / size) * 5;
    return true;
  }

  update(dt: number, wish: Wish, around: Around): void {
    const { fall, jellyfish, map } = this.settings, { at, speed } = this;
    this.landed = 0; this.clock += dt;
    if (wish.jellyfish) {
      this.state = this.state === 'hangs' ? 'falls' : 'hangs';
      // It lifts one up as it opens.
      if (this.state === 'hangs') speed.y = Math.max(speed.y, 7);
    }
    if (wish.fly) {
      this.state = this.state === 'soars' ? 'falls' : 'soars';
      if (this.state === 'soars') speed.y = Math.max(speed.y, 9);
    }
    this.dashes = Math.max(0, this.dashes - dt); this.rests = Math.max(0, this.rests - dt);
    if (wish.dash && this.rests === 0) {
      // From wherever one is: a dash takes off by itself, and one goes on flying after it.
      this.state = 'soars'; this.dashes = this.settings.dash.seconds; this.rests = this.dashes + this.settings.dash.rest;
    }
    if (this.state !== 'soars') this.dashes = 0;
    const soars = this.state === 'soars', hangs = this.state === 'hangs', ground = this.state === 'stands', swims = this.state === 'swims';
    this.jelly = damp(this.jelly, hangs ? 1 : 0, hangs ? 5 : 9, dt);
    const pace = hangs ? (wish.runs ? jellyfish.run : jellyfish.speed) : ground ? (wish.runs ? fall.walkRun : fall.walk) : swims ? fall.swim : wish.runs ? fall.run : fall.steer;
    const grip = ground ? 11 : hangs ? 2 : swims ? 3 : 1.7;
    if (!soars) { speed.x = damp(speed.x, wish.x * pace, grip, dt); speed.z = damp(speed.z, wish.z * pace, grip, dt); }
    if (soars) {
      // Straight to where one looks, rising and diving as well.
      const { hero, dash } = this.settings, dashes = this.dashes > 0, far1 = dashes ? dash.speed : wish.runs ? hero.run : hero.speed, quick = dashes ? dash.grip : hero.grip;
      const aim = dashes && Math.hypot(wish.aim.x, wish.aim.y, wish.aim.z) < 0.2 ? wish.ahead : wish.aim;
      speed.x = damp(speed.x, aim.x * far1, quick, dt); speed.z = damp(speed.z, aim.z * far1, quick, dt);
      speed.y = damp(speed.y, clamp(aim.y + wish.up * 0.6, -1, 1) * far1, quick, dt);
    } else if (hangs) speed.y = damp(speed.y, wish.up * jellyfish.rise * (wish.runs ? 1.6 : 1), 2.2, dt);
    else if ((ground || swims) && wish.jump) { speed.y = fall.jump; this.state = 'falls'; }
    else if (!ground && !swims) speed.y = Math.max(-fall.speed, speed.y - fall.gravity * dt);

    // A step, unless the cat's side is too steep for it. Then along it, if that goes.
    const x = at.x + speed.x * dt, z = at.z + speed.z * dt, most = at.y + 0.6 + Math.hypot(speed.x, speed.z) * dt * 2.2;
    if (around.skin(x, z) <= most) { at.x = x; at.z = z; }
    else if (around.skin(x, at.z) <= most) { at.x = x; speed.z = 0; }
    else if (around.skin(at.x, z) <= most) { at.z = z; speed.x = 0; }
    else { speed.x = 0; speed.z = 0; }
    around.keepOut(at, 0.4);
    const far = Math.hypot(at.x, at.z);
    if (far > map.edge) { at.x *= map.edge / far; at.z *= map.edge / far; }

    if (this.state !== 'stands') at.y += speed.y * dt;
    at.y = Math.min(at.y, map.ceiling);
    // The cat breathes and its back is round: never below the skin.
    at.y = Math.max(at.y, around.skin(at.x, at.z));
    const under = around.floor(at.x, at.y, at.z), water = around.water(at.x, at.z) - DEEP, floor = under?.y ?? -Infinity;
    if (this.state === 'hangs' || this.state === 'soars') {
      const low = Math.max(floor, water + DEEP) + (this.state === 'hangs' ? OVER : 0.5);
      if (at.y < low) { at.y = damp(at.y, low, 8, dt); speed.y = Math.max(0, speed.y); }
    } else if (floor > water) {
      if (this.state === 'stands' ? at.y - floor < 1.2 : speed.y <= 0 && at.y - floor < 0.06 - speed.y * dt) {
        if (this.state !== 'stands') this.landed = -speed.y;
        at.y = floor; speed.y = 0; this.state = 'stands'; this.onCat = under?.cat ?? false;
      } else if (this.state !== 'falls') this.state = 'falls';
    } else if (this.state === 'swims') {
      at.y = damp(at.y, water, 6, dt); speed.y = 0;
    } else if (speed.y <= 0 && at.y <= water + 0.02) {
      this.landed = -speed.y; speed.y = 0; this.state = 'swims';
    } else this.state = 'falls';
    if (this.state !== 'falls') this.row = 0;
    this.bob = jellyfish.bob * Math.sin((this.clock * Math.PI * 2) / jellyfish.bobSeconds) * (this.state === 'soars' ? 0.6 / (1 + Math.hypot(speed.x, speed.y, speed.z) * 0.3) : clamp(this.jelly, 0, 1));
  }
}
