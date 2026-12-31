import type { Character } from './types';

export interface Circle {
  x: number;
  z: number;
  r: number;
}
/** What a creature knows of the world. */
export interface Surroundings {
  /** Trees, rocks, water and fires. */
  solid: Circle[];
  /** The others, who move. */
  others: Roamer[];
  visitor: { x: number; z: number };
  /** Metres into the bare ground; negative on grass. */
  bare(x: number, z: number): number;
  /** 0 to 1: how hard it rains or snows, and how dark it is. */
  wet: number;
  dark: number;
  /** Where one can sit by a fire, and which way one looks there, in radians. */
  seats: { x: number; z: number; turn: number }[];
  /** Dry places under trees. */
  shelters: { x: number; z: number }[];
  chance(): number;
}

export type Mood = 'rest' | 'walk' | 'flee' | 'greet' | 'sit';
/** Nobody goes farther from the middle than this. */
const EDGE = 23;

/** How close the straight way from a to b comes to a circle's middle. */
function passes(ax: number, az: number, bx: number, bz: number, c: Circle): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
  return Math.hypot(ax + dx * t - c.x, az + dz * t - c.z);
}

/** Decides where one creature goes and what it does. Which way it looks is an angle about the vertical, 0 toward +z and growing toward +x. */
export class Roamer {
  mood: Mood = 'rest';
  /** The movement to show, and how fast: 1 is the pace of the file. */
  clip: string;
  pace = 1;
  /** Counts up each time it starts to greet someone, so that it can speak once. */
  greetings = 0;
  x: number;
  z: number;
  turn: number;
  private left = 0;
  private way: { x: number; z: number }[] = [];
  private speed = 0;
  private shyFor = 0;
  private seat = -1;
  private readonly who: Character;
  private readonly around: Surroundings;

  constructor(who: Character, place: { x: number; z: number; turn: number }, around: Surroundings) {
    this.who = who;
    this.around = around;
    this.x = place.x;
    this.z = place.z;
    this.turn = (place.turn * Math.PI) / 180;
    this.clip = who.rests[0].clip;
    this.rest();
  }

  update(dt: number): void {
    const { who, around } = this;
    const { visitor } = around;
    const away = Math.hypot(visitor.x - this.x, visitor.z - this.z);
    this.left -= dt;
    this.shyFor -= dt;

    if (who.shy && who.run && this.mood !== 'flee' && away < who.shy) this.flee();
    if (who.greets && this.shyFor <= 0 && away < who.greets.within && this.mood !== 'greet') {
      this.greetings++;
      this.shyFor = 22;
      if (this.mood !== 'sit') {
        this.mood = 'greet';
        this.clip = who.greets.clip;
        this.pace = 1;
        this.left = who.greets.seconds;
        this.way = [];
      }
    }

    if (this.mood === 'walk' || this.mood === 'flee') this.go(dt);
    else {
      this.speed = 0;
      if (this.mood === 'greet') this.face(Math.atan2(visitor.x - this.x, visitor.z - this.z), dt, 4);
      if (this.mood === 'sit') {
        const seat = around.seats[this.seat];
        this.face(seat.turn, dt, 5);
        this.x += (seat.x - this.x) * Math.min(1, dt * 4);
        this.z += (seat.z - this.z) * Math.min(1, dt * 4);
        if (!this.wantsFire()) this.left = Math.min(this.left, 1.5);
        else this.left = Math.max(this.left, 2);
      }
      // Rain does not let anyone finish a rest in the open, and dusk calls to the fire.
      if (this.mood === 'rest' && this.left > 1.5 && (this.wantsFire() || (this.wantsShelter() && !this.sheltered()))) this.left = 1.5 * around.chance();
      if (this.left <= 0) this.next();
    }
  }

  private wantsFire(): boolean {
    const { seats, dark, wet } = this.around;
    return !!this.who.sits && seats.length > 0 && dark > 0.5 && wet < 0.3 && this.mySeat() >= 0;
  }
  private wantsShelter(): boolean {
    return this.around.wet > 0.3 && this.around.shelters.length > 0;
  }
  private sheltered(): boolean {
    return this.around.shelters.some((dry) => Math.hypot(dry.x - this.x, dry.z - this.z) < 1.3);
  }
  /** A seat that nobody else has. */
  private mySeat(): number {
    if (this.seat >= 0) return this.seat;
    return this.around.seats.findIndex((_, i) => !this.around.others.some((other) => other !== this && other.seat === i));
  }

  private rest(): void {
    const { rests } = this.who;
    const { clip, seconds } = rests[Math.floor(this.around.chance() * rests.length)];
    this.mood = 'rest';
    this.clip = clip;
    this.pace = 0.9 + 0.2 * this.around.chance();
    this.left = seconds[0] + (seconds[1] - seconds[0]) * this.around.chance();
  }

  /** What to do after a rest. */
  private next(): void {
    const { around } = this;
    if (this.wantsFire()) {
      this.seat = this.mySeat();
      const seat = around.seats[this.seat];
      if (this.walkTo(seat.x, seat.z)) return;
    }
    this.seat = -1;
    if (this.wantsShelter()) {
      if (this.sheltered()) return this.rest();
      const near = [...around.shelters].sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z));
      // Each heads for a tree of its own, as long as there are enough.
      const free = near.filter((dry) => !around.others.some((other) => other !== this && Math.hypot(other.goal().x - dry.x, other.goal().z - dry.z) < 1));
      for (const dry of free.slice(0, 4)) if (this.walkTo(dry.x, dry.z)) return;
      return this.rest();
    }
    for (let tries = 0; tries < 40; tries++) {
      const angle = around.chance() * Math.PI * 2;
      const far = 2.5 + 7 * around.chance();
      // Somewhere near by, or, when it has strayed too far for that, anywhere at home.
      const home = tries < 25 ? this : { x: 0, z: 0 };
      const x = home.x + Math.sin(angle) * far * (tries < 25 ? 1 : 1.5);
      const z = home.z + Math.cos(angle) * far * (tries < 25 ? 1 : 1.5);
      if (this.likes(x, z) && this.walkTo(x, z)) return;
    }
    this.rest();
  }

  private likes(x: number, z: number): boolean {
    const { where, near = 0, far = 14 } = this.who.home;
    const out = Math.hypot(x, z);
    const bare = this.around.bare(x, z);
    return out > (where === 'grass' ? near : 0) && out < Math.min(far, EDGE) && (where === 'grass' ? bare < -0.5 : where === 'edge' ? bare > -0.8 && bare < 0.7 : bare > 0.25);
  }

  /** Where it is going, or where it is. */
  goal(): { x: number; z: number } {
    return this.way[this.way.length - 1] ?? this;
  }

  /** Whether nothing stands in the way. What it already touches may be left, not entered further. */
  private open(ax: number, az: number, bx: number, bz: number): boolean {
    if (Math.hypot(bx, bz) > EDGE) return false;
    // The logs by the fire: only whoever sits down there may come close.
    const logs = this.around.seats.every((seat) => Math.hypot(bx - seat.x, bz - seat.z) < 0.1 || Math.hypot(ax - seat.x, az - seat.z) < 0.4 || passes(ax, az, bx, bz, { ...seat, r: 0 }) > 0.35 + this.who.width);
    return logs && this.around.solid.every((c) => {
      const room = c.r + this.who.width;
      const now = Math.hypot(ax - c.x, az - c.z);
      return passes(ax, az, bx, bz, c) >= Math.min(room, now) - 1e-6 && Math.hypot(bx - c.x, bz - c.z) >= room;
    });
  }

  private walkTo(x: number, z: number, mood: 'walk' | 'flee' = 'walk'): boolean {
    const { chance } = this.around;
    let way: { x: number; z: number }[] | undefined;
    if (this.open(this.x, this.z, x, z)) way = [{ x, z }];
    // Otherwise round one corner, or two; the shortest of a few that are found.
    let least = Infinity;
    for (let tries = 0; !way && tries < 160; tries++) {
      const spot = () => ({ x: (this.x + x) / 2 + (chance() - 0.5) * 20, z: (this.z + z) / 2 + (chance() - 0.5) * 20 });
      const corners = tries < 90 ? [spot()] : [spot(), spot()];
      const all = [{ x: this.x, z: this.z }, ...corners, { x, z }];
      let long = 0;
      const free = all.every((to, i) => {
        if (i === 0) return true;
        long += Math.hypot(to.x - all[i - 1].x, to.z - all[i - 1].z);
        return this.open(all[i - 1].x, all[i - 1].z, to.x, to.z);
      });
      if (free && long < least) {
        least = long;
        this.way = all.slice(1);
      }
    }
    if (way) this.way = way;
    else if (least === Infinity) return false;
    this.mood = mood;
    return true;
  }

  private flee(): void {
    const { visitor, chance } = this.around;
    const from = Math.atan2(this.x - visitor.x, this.z - visitor.z);
    let best: { x: number; z: number } | undefined;
    let most = -Infinity;
    for (let tries = 0; tries < 60; tries++) {
      const angle = from + (chance() - 0.5) * (tries < 30 ? 2.2 : 5);
      const far = 6 + 6 * chance();
      const x = this.x + Math.sin(angle) * far;
      const z = this.z + Math.cos(angle) * far;
      if (!this.open(this.x, this.z, x, z)) continue;
      const score = Math.hypot(x - visitor.x, z - visitor.z) + Math.min(3, passes(this.x, this.z, x, z, { ...visitor, r: 0 })) * 2;
      if (score > most) {
        most = score;
        best = { x, z };
      }
    }
    if (!best) return;
    this.way = [best];
    this.mood = 'flee';
  }

  private face(turn: number, dt: number, quick: number): number {
    const off = Math.atan2(Math.sin(turn - this.turn), Math.cos(turn - this.turn));
    this.turn += off * (1 - Math.exp(-dt * quick));
    return off;
  }

  private go(dt: number): void {
    const { who, around } = this;
    const to = this.way[0];
    const gait = this.mood === 'flee' && who.run ? who.run : who.walk;
    const dx = to ? to.x - this.x : 0;
    const dz = to ? to.z - this.z : 0;
    const far = Math.hypot(dx, dz);
    if (!to || far < 0.12) {
      this.way.shift();
      if (this.way.length) return;
      if (this.seat >= 0 && this.mood === 'walk' && who.sits) {
        this.mood = 'sit';
        this.clip = who.sits;
        this.pace = 1;
        this.left = 10;
      } else this.rest();
      return;
    }
    const off = this.face(Math.atan2(dx, dz), dt, this.mood === 'flee' ? 9 : 4.5);
    // It slows down to turn and before it stops.
    const wish = gait.speed * Math.max(0.08, Math.cos(Math.min(Math.abs(off), 1.5))) * Math.min(1, this.way.length > 1 ? 1 : 0.35 + far / (gait.speed * 0.8));
    this.speed += (wish - this.speed) * (1 - Math.exp(-dt * 6));
    const step = Math.min(this.speed * dt, far);
    const x = this.x + (dx / far) * step;
    const z = this.z + (dz / far) * step;
    // Nobody walks into anybody.
    const closer = (o: { x: number; z: number }, room: number) => Math.hypot(o.x - x, o.z - z) < room && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - this.x, o.z - this.z);
    if (around.others.some((other) => other !== this && closer(other, who.width + other.who.width)) || (this.mood === 'walk' && closer(around.visitor, who.width + 0.5))) {
      this.seat = -1;
      this.rest();
      this.left = 1 + 2 * around.chance();
      return;
    }
    this.x = x;
    this.z = z;
    this.clip = gait.clip;
    this.pace = Math.max(0.3, this.speed / gait.stride);
  }
}

/** What there is to talk about. */
export function topicOf(mood: Mood, weather: { rain: number; snow: number; lying: number; strikes: number; tornado: number }, hour: { stars: number; level: number }): string {
  if (weather.strikes > 2 || weather.tornado > 0.5) return 'storm';
  if (weather.rain > 0.4) return 'rain';
  if (weather.lying > 0.4 || weather.snow > 0.5) return 'snow';
  if (mood === 'sit') return 'fire';
  if (hour.stars > 0.5) return 'night';
  return hour.level < 0.92 ? 'evening' : 'day';
}
