import type { FeatherLevel } from './types';

/** Flying for a while: one hardly sinks, a little more toward the end, and then falls as usual. Landing gives the time back. */
export class Flight {
  /** Seconds that are left. */
  left: number;
  flies = false;
  private readonly rules: FeatherLevel['fly'];

  constructor(rules: FeatherLevel['fly']) {
    this.rules = rules;
    this.left = rules.seconds;
  }

  refill(): void {
    this.left = this.rules.seconds;
    this.flies = false;
  }

  /** `wants`: the key is held. `airborne`: there is nothing under the feet. */
  update(dt: number, wants: boolean, airborne: boolean): void {
    if (!airborne) {
      this.refill();
      return;
    }
    this.flies = wants && this.left > 0;
    if (this.flies) this.left = Math.max(0, this.left - dt);
  }

  /** Metres a second downward just now. */
  get sinks(): number {
    const [first, last] = this.rules.sink;
    const gone = 1 - this.left / this.rules.seconds;
    return first + (last - first) * gone * gone;
  }
}
