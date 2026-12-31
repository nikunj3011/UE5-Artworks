import type { FeatherLevel, FeatherStage } from './types';

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
const NUMBERS = ['amount', 'wind', 'wild', 'pull', 'mute'] as const;
type Air = Record<(typeof NUMBERS)[number], number>;

/** Runs the feather level: a few black feathers, then wind with thousands, then a tornado of them, which breaks when it is hit. */
export class FeatherRun {
  readonly now: Air = { amount: 0, wind: 0, wild: 0, pull: 0, mute: 0 };
  /** True on the one update in which a stage begins. */
  began = true;
  private from: Air = { ...this.now };
  private at = 0;
  private since = 0;
  /** Seconds of slow motion that are left, and which one it is. */
  private slowed = 0;
  private slowest: 'hit' | 'last' = 'hit';
  private readonly level: FeatherLevel;

  constructor(level: FeatherLevel) {
    this.level = level;
  }

  get stage(): FeatherStage {
    return this.level.stages[this.at];
  }

  restart(): void {
    Object.assign(this.now, { amount: 0, wind: 0, wild: 0, pull: 0, mute: this.level.stages[0].mute });
    this.slowed = 0;
    this.enter(0);
  }

  /** The blow that ends it: a long moment of slow motion, and the tornado is over. */
  burst(): void {
    this.slowest = 'last';
    this.slowed = this.level.slow.last.seconds;
    this.enter(this.level.stages.findIndex(({ kind }) => kind === 'after'));
  }

  /** A slash that wounds it: time stumbles, and it goes on. */
  stagger(): void {
    this.slowest = 'hit';
    this.slowed = this.level.slow.hit.seconds;
  }

  /** How fast time runs for the feathers, 1 as usual. It picks up again gently. */
  get speed(): number {
    const { seconds, speed } = this.level.slow[this.slowest];
    return this.slowed <= 0 ? 1 : speed + (1 - speed) * (1 - smooth(this.slowed / (seconds * 0.5)));
  }

  update(dt: number): void {
    // The first update of a stage tells of it.
    this.began = this.since === 0;
    this.slowed = Math.max(0, this.slowed - dt);
    this.since += dt * this.speed;
    const { stage } = this;
    const t = smooth(this.since / stage.change);
    for (const key of NUMBERS) this.now[key] = this.from[key] + (stage[key] - this.from[key]) * t;
    if (stage.seconds !== null && this.since >= stage.seconds) this.enter(this.at + 1);
  }

  private enter(at: number): void {
    this.at = at;
    this.since = 0;
    this.from = { ...this.now };
  }
}

/** The arm at a moment: how far it is up in view, drawn back or stretched out (-1 to 1), and how much the hand is a fist or wide open. */
export interface Pose {
  up: number;
  out: number;
  fist: number;
  open: number;
}

/** One punch after another: draw back, strike, and then either take the arm back or, after a hit, open the hand and reach on. */
export class Punch {
  readonly pose: Pose = { up: 0, out: 0, fist: 0, open: 0 };
  /** True on the one update in which the fist arrives. */
  struck = false;
  private t = -1;
  private hit = false;
  private readonly times: FeatherLevel['punch'];

  constructor(times: FeatherLevel['punch']) {
    this.times = times;
  }

  get busy(): boolean {
    return this.t >= 0;
  }

  start(): void {
    if (!this.busy) {
      this.t = 0;
      this.hit = false;
    }
  }

  /** Tell it that the fist met the tornado. */
  land(): void {
    this.hit = true;
  }

  stop(): void {
    this.t = -1;
  }

  /** `ready`, 0 to 1: how far the hand is raised while nothing happens. */
  update(dt: number, ready: number): void {
    const { windUp, strike, hold, reachOut, back } = this.times;
    const { pose } = this;
    const before = this.t;
    this.struck = false;
    let up = ready;
    let out = 0;
    let fist = ready * 0.8;
    let open = 0;
    if (this.busy) {
      this.t += dt;
      const { t } = this;
      const arrives = windUp + strike;
      this.struck = before < arrives && t >= arrives;
      const reaching = this.hit ? reachOut : 0;
      const leaves = arrives + hold + reaching;
      const home = smooth((t - leaves) / back);
      up = 1 + (ready - 1) * home;
      if (t < windUp) out = -smooth(t / windUp);
      else if (t < arrives) out = -1 + 2 * ((t - windUp) / strike) ** 0.6;
      else out = 1 - home;
      // After a hit the hand opens and goes on, a little farther than the punch.
      const opening = this.hit ? smooth((t - arrives - hold) / 0.5) * (1 - home) : 0;
      out += opening * 0.3 * smooth((t - arrives - hold) / Math.max(0.01, reachOut));
      fist = (1 - opening) * (1 - home) + ready * 0.8 * home;
      open = opening;
      if (home >= 1) this.t = -1;
    }
    // Between punches the arm follows softly; in one it is exactly where it should be.
    const k = this.busy ? 1 - Math.exp(-dt * 60) : 1 - Math.exp(-dt * 7);
    pose.up += (up - pose.up) * k;
    pose.out += (out - pose.out) * k;
    pose.fist += (fist - pose.fist) * k;
    pose.open += (open - pose.open) * k;
  }
}

/** How strongly the visitor feels the tornado, 0 to 1: nothing at `sight`, all of it at its side. */
export function feltAt(distance: number, tornado: FeatherLevel['tornado']): number {
  return smooth(1 - (distance - tornado.solid) / (tornado.sight - tornado.solid)) ** 1.4;
}

/** Whether a punch thrown from here, looking that way (x and z, any length), reaches the tornado. */
export function inReach(from: { x: number; z: number }, look: { x: number; z: number }, level: FeatherLevel): boolean {
  const x = level.tornado.at[0] - from.x;
  const z = level.tornado.at[1] - from.z;
  const far = Math.hypot(x, z);
  return far < level.punch.reach && (x * look.x + z * look.z) / (far * (Math.hypot(look.x, look.z) || 1)) > 0.7;
}
