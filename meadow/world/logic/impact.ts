/** Shaking that is strong at once and dies away. Give it a jolt with `add`; `now` is how much there is. */
export class Shake {
  now = 0;
  private readonly seconds: number;

  /** `seconds`: how long a jolt of 1 takes to die away. */
  constructor(seconds: number) {
    this.seconds = seconds;
  }

  /** Jolts do not pile up: the strongest one counts. */
  add(strength: number): void {
    this.now = Math.max(this.now, strength);
  }

  update(dt: number): number {
    this.now = Math.max(0, this.now - dt / this.seconds);
    // Squared, so that it ends softly.
    return this.now * this.now;
  }
}

/** The burst of light at a blow. It is there at once, stays, and gives way to the world again. */
export class Burst {
  /** How much of it there is, 0 to 1, and how far it has come, 0 to 1. */
  much = 0;
  gone = 0;
  /** A number of its own for every burst. */
  count = 0;
  private since = 0;
  private seconds = 0;
  private fade = 1;

  start({ seconds, fade }: { seconds: number; fade: number }): void {
    this.seconds = seconds;
    this.fade = fade;
    this.since = this.gone = 0;
    this.much = 1;
    this.count += 1;
  }

  stop(): void {
    this.much = 0;
  }

  update(dt: number): void {
    if (this.much <= 0) return;
    this.since += dt;
    this.gone = Math.min(1, this.since / (this.seconds + this.fade));
    const left = Math.max(0, Math.min(1, 1 - (this.since - this.seconds) / this.fade));
    this.much = left * left * (3 - 2 * left);
  }
}
