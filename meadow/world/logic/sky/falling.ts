import { between, chances, type Chance } from './chance';
import { planBuilding, type Building } from './buildings';

export interface FallSettings { speed: number[]; top: number; widest: number; sizes: { share: number; from: number; to: number }[] }
/** What the buildings fall onto: the height at a spot, and whether that is the sea. */
export type Below = (x: number, z: number) => { y: number; sea: boolean };
export interface Falling {
  plan: Building; x: number; y: number; z: number; turn: number; spin: number; speed: number;
  /** How much larger it is than planned, and with that how far out, high and deep it reaches, in metres. */
  scale: number; radius: number; height: number; deep: number;
  state: 'falls' | 'goes'; since: number; size: number; clock: number;
}

/** Buildings that come down from the sky. Where one touches the sea or the cat it turns into a cloud, and another one follows at the top. */
export class FallingBuildings {
  readonly list: Falling[] = [];
  /** Those that have touched the sea or the cat and are turning into clouds. One can no longer stand on them. */
  readonly going: Falling[] = [];
  /** Those that touched in the last update. */
  touched: Falling[] = [];
  private seed: number;
  private readonly chance: Chance;
  constructor(private readonly settings: FallSettings, private readonly reach: number, count: number, seed: number, private readonly below: Below, private readonly start: { x: number; z: number }) {
    this.seed = seed;
    this.chance = chances(seed ^ 77);
    for (let i = 0; i < count; i++) this.list.push({ ...this.fresh(190 + ((settings.top - 190) * i) / count, true), since: 99, size: 1 });
  }
  /** `first`: one of those that are there from the start, which must not hide the cat from the first view. */
  private fresh(y: number, first = false): Falling {
    const { chance } = this;
    const plan = planBuilding(this.seed++);
    let lot = chance(), size = this.settings.sizes[0];
    for (const one of this.settings.sizes) { size = one; lot -= one.share; if (lot < 0) break; }
    const scale = Math.min(between(chance, size.from, size.to), this.settings.widest / plan.radius), radius = plan.radius * scale;
    // Of some spots the one with the most room round it.
    let x = 0, z = 0, room = -Infinity;
    for (let tries = 0; tries < 40 && room < 6; tries++) {
      const angle = chance() * Math.PI * 2, far = Math.sqrt(between(chance, 0.01, 1)) * this.reach, tx = Math.cos(angle) * far, tz = Math.sin(angle) * far;
      let free = Math.hypot(tx - this.start.x, tz - this.start.z) - radius - 14;
      for (const other of this.list) free = Math.min(free, Math.hypot(other.x - tx, other.z - tz) - other.radius - radius);
      // A large one comes down wholly on the cat or wholly beside it.
      const wet = this.below(tx, tz).sea;
      if (radius > 16 && [0, 1, 2, 3, 4, 5].some((i) => this.below(tx + Math.cos(i * 1.047) * radius, tz + Math.sin(i * 1.047) * radius).sea !== wet)) free -= 60;
      if (first && radius > 12 && tz > -60 && tz < this.start.z + radius && Math.abs(tx - this.start.x) < radius + 50 + (this.start.z - tz) * 0.3) free -= 90;
      if (free > room) { room = free; x = tx; z = tz; }
    }
    // Large ones come down more slowly.
    const [slow, fast] = this.settings.speed, heavy = Math.min(1, scale / 4);
    return { plan, x, y, z, scale, radius, height: plan.height * scale, deep: plan.deep * scale, turn: chance() * 6.28, spin: between(chance, -0.04, 0.04) / Math.max(1, scale), speed: slow + (fast - slow) * (1 - heavy) * between(chance, 0.4, 1), state: 'falls', since: 0, size: 0.001, clock: chance() * 50 };
  }
  update(dt: number): void {
    this.touched = [];
    this.list.forEach((body, i) => {
      body.since += dt; body.clock += dt;
      // It grows out of nothing high up.
      body.size = Math.min(1, 0.001 + body.since / 3);
      body.y -= body.speed * dt;
      body.turn += body.spin * dt;
      if (body.y - body.deep > this.below(body.x, body.z).y) return;
      // Its lowest tip has touched: it turns into a cloud, and another one sets out at the top at once.
      body.state = 'goes'; body.since = 0;
      this.touched.push(body); this.going.push(body);
      this.list[i] = this.fresh(this.settings.top);
    });
    for (const body of this.going) { body.since += dt; const t = Math.max(0, body.since - 0.9) / 1.1; body.size = Math.max(0.001, 1 - t * t); }
    while (this.going.length && this.going[0].since > 2) this.going.shift();
  }
  /** From the world into the building: its own x, height and z. */
  private into(body: Falling, x: number, y: number, z: number): [number, number, number] {
    const dx = x - body.x, dz = z - body.z, c = Math.cos(body.turn), s = Math.sin(body.turn);
    return [(dx * c - dz * s) / body.scale, (y - body.y) / body.scale, (dx * s + dz * c) / body.scale];
  }
  /** The highest roof at or below `y`, with a step's allowance. */
  floor(x: number, y: number, z: number): { y: number; body: Falling } | undefined {
    let best: { y: number; body: Falling } | undefined;
    for (const body of this.list) {
      if (Math.hypot(x - body.x, z - body.z) > body.radius) continue;
      const [lx, ly, lz] = this.into(body, x, y, z);
      for (const b of body.plan.blocks) {
        const u = Math.abs(lx - b.x) / (b.w / 2), v = Math.abs(lz - b.z) / (b.d / 2);
        if (b.round ? Math.hypot(u, v) > 1 : u > 1 || v > 1) continue;
        const top = b.top + b.rise * (1 - (b.round ? Math.hypot(u, v) : u));
        const y1 = top * body.scale + body.y;
        if (top <= ly + 1.1 / body.scale && (!best || y1 > best.y)) best = { y: y1, body };
      }
    }
    return best;
  }
  /** Whether a spot is inside a wall, a roof or the earth below. */
  inside(x: number, y: number, z: number): boolean {
    return this.list.some((body) => {
      if (Math.hypot(x - body.x, z - body.z) > body.radius || y > body.y + body.height * 1.5 || y < body.y - body.deep) return false;
      const [lx, ly, lz] = this.into(body, x, y, z);
      return body.plan.blocks.some((b) => {
        const u = Math.abs(lx - b.x) / (b.w / 2), v = Math.abs(lz - b.z) / (b.d / 2), far = b.round ? Math.hypot(u, v) : Math.max(u, v);
        return far < 1 && ly > b.low && ly < b.top + b.rise * (1 - (b.round ? far : u));
      });
    });
  }
  /** Moves somebody `wide` across out of the walls. */
  keepOut(at: { x: number; y: number; z: number }, wide: number): void {
    for (const body of this.list) {
      if (Math.hypot(at.x - body.x, at.z - body.z) > body.radius + wide) continue;
      for (const b of body.plan.blocks) {
        const [lx, ly, lz] = this.into(body, at.x, at.y, at.z);
        if (ly + 1.6 / body.scale < b.low || ly > b.top - 1.1 / body.scale) continue;
        const dx = lx - b.x, dz = lz - b.z, hw = b.w / 2 + wide / body.scale, hd = b.d / 2 + wide / body.scale;
        let mx = 0, mz = 0;
        if (b.round) {
          const far = Math.hypot(dx, dz) || 1;
          if (far >= hw) continue;
          mx = (dx / far) * (hw - far); mz = (dz / far) * (hw - far);
        } else {
          if (Math.abs(dx) >= hw || Math.abs(dz) >= hd) continue;
          if (hw - Math.abs(dx) < hd - Math.abs(dz)) mx = Math.sign(dx || 1) * (hw - Math.abs(dx));
          else mz = Math.sign(dz || 1) * (hd - Math.abs(dz));
        }
        const c = Math.cos(body.turn), s = Math.sin(body.turn);
        at.x += (mx * c + mz * s) * body.scale; at.z += (-mx * s + mz * c) * body.scale;
      }
    }
  }
}
