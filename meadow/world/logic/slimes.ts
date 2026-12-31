import { Cubes } from './cubes';
import { Jumper } from './jumping';
import { Rider, type Rail } from './rails';
import type { FeatherLevel } from './types';

/** Something round that nobody gets through, seen from above. */
interface Round { x: number; z: number; r: number }

/** What the slimes need to know about the world. */
export interface Field {
  ground(x: number, z: number): number;
  solid: Round[];
  rails: Rail[];
  chance(): number;
}

/** Something that happened to a slime and has to be shown or heard. */
export interface Happening {
  kind: 'eaten' | 'pop' | 'pad' | 'cube' | 'touch' | 'blown';
  x: number; y: number; z: number;
  size: number;
  shade: number;
  /** `cube`: which one. `touch`: the way it pushes the visitor. */
  cube: number;
  pushX: number; pushZ: number;
}

export interface Slime {
  x: number; z: number;
  /** Which way it looks, as an angle. */
  turn: number;
  size: number;
  shade: number;
  /** Seconds since it came out of the ground. */
  age: number;
  /** How flat it is after a landing, 1 to 0. */
  flat: number;
  /** Seconds since it was blown away, or below 0. */
  blown: number;
  /** How far the black holes have swallowed it, 0 to 1, or below 0, and where that began. */
  swallowed: number;
  fromX: number; fromY: number; fromZ: number;
  jumper: Jumper;
  rider: Rider;
  cubes: Cubes;
  /** Its own way, and the speed something else gave it, in metres a second. */
  goX: number; goZ: number;
  flungX: number; flungZ: number;
  wait: number;
  calm: number;
}

/** Slimes that come out of the ground all around and hop toward the visitor. Pads, rails, cubes and stones do to them what they do to the visitor. */
export class Slimes {
  readonly list: Slime[] = [];
  /** How many have been destroyed. */
  gone = 0;
  private next = 0;
  private from = 0;
  private blade: [number, number, number] = [0, 0, 0];
  private readonly level: FeatherLevel;
  private readonly field: Field;
  private happenings: Happening[] = [];

  constructor(level: FeatherLevel, field: Field) {
    this.level = level;
    this.field = field;
  }

  restart(): void {
    this.list.length = 0;
    this.gone = this.from = 0;
    this.next = this.level.slimes.wait;
  }

  /** Moves them all. `feet` is the height of the visitor's feet. Gives what happened. */
  update(dt: number, x: number, feet: number, z: number): Happening[] {
    this.happenings = [];
    const { every, most, seconds } = this.level.slimes;
    this.next -= dt;
    if (this.next <= 0 && this.list.length < most) {
      // They come faster as time goes on.
      this.next = every * Math.max(0.45, 1 - this.gone / seconds);
      this.rise();
    }
    for (const slime of [...this.list]) {
      if (slime.swallowed < 0) this.move(slime, dt, x, feet, z);
      else if (this.sink(slime, dt)) this.pop(slime, 'eaten');
    }
    this.part();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const slime = this.list[i];
      const landed = slime.blown > 0.15 && slime.jumper.stands;
      if (landed || slime.blown > 2.4 || Math.hypot(slime.x, slime.z) > 70) this.pop(slime);
    }
    return this.happenings;
  }

  /** A blow from here: everything ahead that is near enough. With `power` they are blown away, without it they burst on the spot. Says how many it met. */
  strike(x: number, y: number, z: number, wayX: number, wayY: number, wayZ: number, reach: number, power: boolean): number {
    return this.meet(power, wayX, wayY, wayZ, (offX, offY, offZ, size) => {
      const far = Math.hypot(offX, offY, offZ);
      return far < reach + size && offX * wayX + offY * wayY + offZ * wayZ > far * 0.35;
    }, x, y, z);
  }

  /** A blade of air between `low` and `high` metres on its way. It cuts `wide` metres to either side along `side`, and `thick` across it. */
  slice(from: [number, number, number], way: [number, number, number], side: [number, number, number], low: number, high: number, wide: number, thick: number, power: boolean): number {
    return this.meet(power, ...way, (offX, offY, offZ, size) => {
      const ahead = offX * way[0] + offY * way[1] + offZ * way[2];
      if (ahead < low - size || ahead > high + size) return false;
      const along = offX * side[0] + offY * side[1] + offZ * side[2];
      const across = Math.sqrt(Math.max(0, offX * offX + offY * offY + offZ * offZ - ahead * ahead - along * along));
      return Math.abs(along) < wide + size * 0.6 && across < thick + size * 0.6;
    }, ...from);
  }

  /** The gravity of the black holes: whatever hops or hangs in the air within reach is drawn in and led round the visitor, or, with `swallows` on, all the way in and swallowed. `blade`: where they are, x, height and z. */
  attract(dt: number, x: number, z: number, feet: number, blade: [number, number, number]): void {
    const { reach, pull, swirl, keep, swallows, swallow } = this.level.power.field;
    this.blade = blade;
    for (const slime of this.list) {
      if (slime.blown >= 0 || slime.swallowed >= 0 || slime.rider.rides || Math.abs(slime.jumper.feet - feet) > reach) continue;
      const offX = x - slime.x;
      const offZ = z - slime.z;
      const far = Math.hypot(offX, offZ);
      if (far >= reach || far < 0.05) continue;
      // It cannot knock the visitor back meanwhile.
      slime.calm = Math.max(slime.calm, 0.3);
      if (swallows && far < swallow) {
        slime.swallowed = 0;
        slime.fromX = slime.x;
        slime.fromY = slime.jumper.feet;
        slime.fromZ = slime.z;
        continue;
      }
      const deep = 1 - far / reach;
      // Swallowed, they come faster and faster. Otherwise those that have come too close go outward again.
      const inward = swallows ? pull * (0.25 + 0.75 * deep * deep + 0.35 * deep) : far > keep ? pull * (0.35 + 0.65 * deep) * Math.min(1, (far - keep) / 0.6) : -pull * 0.6 * (1 - far / keep);
      const round = swirl * deep;
      slime.x += ((offX / far) * inward - (offZ / far) * round) * dt;
      slime.z += ((offZ / far) * inward + (offX / far) * round) * dt;
    }
  }

  /** The last moment of a slime: it winds into the blade. Says whether it is over. */
  private sink(slime: Slime, dt: number): boolean {
    slime.swallowed += dt / this.level.power.field.swallowSeconds;
    const t = Math.min(1, slime.swallowed);
    // Slowly at first, and then all at once.
    const k = t * t * (0.4 + 0.6 * t);
    const [x, y, z] = this.blade;
    const wide = (1 - k) * 0.5 * Math.sin(t * Math.PI);
    const turn = t * 7;
    slime.x = slime.fromX + (x - slime.fromX) * k + Math.cos(turn) * wide;
    slime.z = slime.fromZ + (z - slime.fromZ) * k + Math.sin(turn) * wide;
    slime.jumper.stand(slime.fromY + (y - slime.fromY) * k);
    slime.turn += dt * (6 + 22 * t);
    return t >= 1;
  }

  private meet(power: boolean, wayX: number, wayY: number, wayZ: number, near: (offX: number, offY: number, offZ: number, size: number) => boolean, x: number, y: number, z: number): number {
    let met = 0;
    for (const slime of [...this.list]) {
      if (slime.blown >= 0 || slime.swallowed >= 0 || !near(slime.x - x, slime.jumper.feet + slime.size * 0.5 - y, slime.z - z, slime.size * 0.6)) continue;
      met += 1;
      if (power) this.blow(slime, wayX, wayY, wayZ, 1);
      else this.pop(slime);
    }
    return met;
  }

  /** Off it flies. Whatever it hits flies as well. */
  private blow(slime: Slime, wayX: number, wayY: number, wayZ: number, much: number): void {
    const { force, up } = this.level.power;
    if (slime.rider.rides) slime.rider.leave();
    slime.blown = 0;
    slime.flungX = wayX * force * much;
    slime.flungZ = wayZ * force * much;
    slime.goX = slime.goZ = 0;
    slime.jumper.hurl(up * much + Math.max(0, wayY) * force * 0.5);
    this.tell('blown', slime);
  }

  private pop(slime: Slime, kind: 'pop' | 'eaten' = 'pop'): void {
    const at = this.list.indexOf(slime);
    if (at < 0) return;
    this.list.splice(at, 1);
    this.gone += 1;
    this.tell(kind, slime);
  }

  private tell(kind: Happening['kind'], { x, z, jumper, size, shade }: Slime, more: Partial<Happening> = {}): void {
    this.happenings.push({ kind, x, y: jumper.feet, z, size, shade, cube: 0, pushX: 0, pushZ: 0, ...more });
  }

  /** One more, from the next of the places. */
  private rise(): void {
    const { from, size, colors, hop } = this.level.slimes;
    const { chance, rails, ground } = this.field;
    const [x, z] = from[this.from % from.length];
    this.from += 1;
    const jumper = new Jumper({ ...this.level.jump, height: hop });
    jumper.stand(ground(x, z));
    this.list.push({
      x: x + (chance() - 0.5) * 3, z: z + (chance() - 0.5) * 3, turn: 0, size: size[0] + (size[1] - size[0]) * chance() ** 1.6, shade: Math.floor(chance() * colors.length),
      age: 0, flat: 0, blown: -1, swallowed: -1, fromX: 0, fromY: 0, fromZ: 0, jumper, rider: new Rider(this.level.rails, rails), cubes: new Cubes(this.level.cubes),
      goX: 0, goZ: 0, flungX: 0, flungZ: 0, wait: 0.7 + chance() * 0.5, calm: 0,
    });
  }

  /** Where it wants to go: to the visitor, or, if they are high up, to the nearest thing that leads up. */
  private aim(slime: Slime, x: number, feet: number, z: number): [number, number] {
    const own = slime.jumper.feet;
    if (feet - own < 2.4) return [x, z];
    let best: [number, number] = [x, z];
    let least = Infinity;
    const offer = (toX: number, toZ: number) => {
      const far = Math.hypot(toX - slime.x, toZ - slime.z);
      if (far < least) { least = far; best = [toX, toZ]; }
    };
    for (const { x: padX, y, z: padZ, bounce } of this.level.jump.platforms) if (bounce && y - own < 1) offer(padX, padZ);
    for (const rail of this.field.rails) for (const metres of [1, rail.long - 1]) { const spot = rail.at(metres); if (spot.y - own < 1.3 && spot.y > own - 0.5) offer(spot.x, spot.z); }
    return best;
  }

  private move(slime: Slime, dt: number, x: number, feet: number, z: number): void {
    const { speed, hop, pause, touch } = this.level.slimes;
    const { ground, solid, chance } = this.field;
    const { jumper, rider, cubes } = slime;
    slime.age += dt;
    slime.flat = Math.max(0, slime.flat - dt * 3.2);
    slime.calm = Math.max(0, slime.calm - dt);
    if (slime.blown >= 0) slime.blown += dt;

    if (rider.rides) {
      const ends = rider.update(dt);
      const { spot, way } = rider;
      if (!spot) return;
      slime.x = spot.x;
      slime.z = spot.z;
      slime.turn = Math.atan2(spot.alongX * way, spot.alongZ * way);
      jumper.stand(spot.y);
      // It jumps off where the visitor is near.
      if (!ends && (Math.hypot(x - spot.x, z - spot.z) > 2.6 || Math.abs(feet - spot.y) > 4)) return;
      slime.flungX = spot.alongX * way * rider.speed * 0.7;
      slime.flungZ = spot.alongZ * way * rider.speed * 0.7;
      jumper.leap(ends ? 0.2 : 0.8);
      rider.leave();
      return;
    }
    rider.update(dt);

    const thrust = cubes.update(dt, slime.x, jumper.feet - 0.9 + slime.size * 0.5, slime.z);
    if (thrust) {
      slime.flungX = thrust.x;
      slime.flungZ = thrust.z;
      jumper.hurl(thrust.y);
      this.tell('cube', slime, { cube: thrust.cube });
    }

    const [aimX, aimZ] = this.aim(slime, x, feet, z);
    const toX = aimX - slime.x;
    const toZ = aimZ - slime.z;
    const far = Math.max(0.01, Math.hypot(toX, toZ));
    if (slime.blown < 0) slime.turn += Math.atan2(Math.sin(Math.atan2(toX, toZ) - slime.turn), Math.cos(Math.atan2(toX, toZ) - slime.turn)) * Math.min(1, dt * 5);
    if (jumper.stands) {
      slime.goX *= Math.exp(-12 * dt);
      slime.goZ *= Math.exp(-12 * dt);
      slime.flungX *= Math.exp(-9 * dt);
      slime.flungZ *= Math.exp(-9 * dt);
      slime.wait -= dt;
      if (slime.wait <= 0 && slime.blown < 0) {
        slime.wait = pause[0] + (pause[1] - pause[0]) * chance();
        const stride = Math.min(speed, far / 0.5);
        slime.goX = (toX / far) * stride;
        slime.goZ = (toZ / far) * stride;
        // Higher where it has to get onto something.
        jumper.leap(feet - jumper.feet > 0.5 && far < 3.5 ? hop * 2 : hop);
      }
    } else {
      // In the air it can steer a little.
      const k = 1 - Math.exp(-1.3 * dt);
      if (slime.blown < 0) {
        slime.goX += ((toX / far) * Math.min(speed, far * 2) - slime.goX) * k;
        slime.goZ += ((toZ / far) * Math.min(speed, far * 2) - slime.goZ) * k;
      }
      const drag = Math.exp(-(slime.blown >= 0 ? 0.25 : 0.9) * dt);
      slime.flungX *= drag;
      slime.flungZ *= drag;
    }
    slime.x += (slime.goX + slime.flungX) * dt;
    slime.z += (slime.goZ + slime.flungZ) * dt;

    // Out of trunks and rocks, and of the sides of the stones.
    const around = slime.size * 0.5;
    for (const { x: midX, z: midZ, r } of solid) this.keepOut(slime, midX, midZ, r + around);
    for (const platform of this.level.jump.platforms) if (jumper.blocks(platform)) this.keepOut(slime, platform.x, platform.z, platform.r + around);

    jumper.update(dt, slime.x, slime.z, ground(slime.x, slime.z), false);
    if (jumper.landed > 1.5) slime.flat = 1;
    if (jumper.thrown) {
      slime.flat = 0;
      this.tell('pad', slime);
    }
    if (slime.blown < 0 && !jumper.stands && jumper.rising < 2.5 && rider.mount(slime.x, jumper.feet, slime.z, toX, toZ)) {
      slime.goX = slime.goZ = slime.flungX = slime.flungZ = 0;
      return;
    }

    /* the visitor */
    const offX = x - slime.x;
    const offZ = z - slime.z;
    const near = Math.hypot(offX, offZ);
    if (slime.blown < 0 && slime.calm <= 0 && slime.age > 0.8 && near < slime.size * 0.6 + 0.45 && jumper.feet < feet + 1.7 && feet < jumper.feet + slime.size) {
      const k = touch / Math.max(near, 0.05);
      slime.calm = 1.1;
      this.tell('touch', slime, { pushX: offX * k, pushZ: offZ * k });
      // It bounces off as well.
      slime.goX = -offX * k * 0.45;
      slime.goZ = -offZ * k * 0.45;
      jumper.leap(hop);
    }
  }

  private keepOut(slime: Slime, x: number, z: number, r: number): void {
    const offX = slime.x - x;
    const offZ = slime.z - z;
    const far = Math.hypot(offX, offZ);
    if (far >= r || far < 0.001) return;
    slime.x = x + (offX / far) * r;
    slime.z = z + (offZ / far) * r;
  }

  /** They do not sink into one another, and one that is blown away takes others along. */
  private part(): void {
    const { list } = this;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, b] = [list[i], list[j]];
      if (a.swallowed >= 0 || b.swallowed >= 0) continue;
      const offX = b.x - a.x;
      const offZ = b.z - a.z;
      const far = Math.hypot(offX, offZ);
      const room = (a.size + b.size) * 0.55;
      if (far >= room || far < 0.001 || Math.abs(a.jumper.feet - b.jumper.feet) > room) continue;
      if (a.blown >= 0 !== b.blown >= 0) {
        const [flies, stands] = a.blown >= 0 ? [a, b] : [b, a];
        const fast = Math.hypot(flies.flungX, flies.flungZ);
        if (fast > 6) this.blow(stands, flies.flungX / fast, 0, flies.flungZ / fast, 0.75);
        continue;
      }
      if (a.rider.rides || b.rider.rides) continue;
      const k = ((room - far) / far) * 0.25;
      a.x -= offX * k;
      a.z -= offZ * k;
      b.x += offX * k;
      b.z += offZ * k;
    }
  }
}

/** Orbs that enchant the blade for a while. Each comes back some time after it was taken. */
export class Orbs {
  /** Seconds until each is there again; 0 when it is. */
  readonly rest: number[];
  /** Seconds of enchantment that are left. */
  left = 0;
  private readonly rules: FeatherLevel['power'];

  constructor(rules: FeatherLevel['power']) {
    this.rules = rules;
    this.rest = rules.at.map(() => 0);
  }

  restart(): void {
    this.rest.fill(0);
    this.left = 0;
  }

  /** `y`: the middle of the visitor's body. Says which orb was taken in this update, or -1. */
  update(dt: number, x: number, y: number, z: number): number {
    this.left = Math.max(0, this.left - dt);
    let taken = -1;
    this.rules.at.forEach(([orbX, orbY, orbZ], i) => {
      this.rest[i] = Math.max(0, this.rest[i] - dt);
      if (this.rest[i] > 0 || taken >= 0 || Math.hypot(orbX - x, orbY - y, orbZ - z) > this.rules.near) return;
      this.rest[i] = this.rules.again;
      this.left = this.rules.seconds;
      taken = i;
    });
    return taken;
  }
}
