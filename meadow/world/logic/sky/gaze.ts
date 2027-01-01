import { damp } from './chance';

/** Where the cat looks and when it blinks. Mostly it watches the visitor, now and then something else catches its eye. */
export class Gaze {
  x = 0;
  y = 0;
  /** How far the lids are open, 0 to 1, and how wide the pupils are. */
  open = 1;
  wide = 0.5;
  private wait = 1;
  private elsewhere: { x: number; y: number } | undefined;
  private blinkIn = 2;
  private blink = 1;
  private blinkFor = 0.3;

  update(dt: number, x: number, y: number, far: number): void {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.elsewhere = Math.random() < 0.3 ? { x: Math.random() * 1.8 - 0.9, y: Math.random() * 1.4 - 0.7 } : undefined;
      this.wait = this.elsewhere ? 0.7 + Math.random() * 1.3 : 2 + Math.random() * 4;
    }
    const to = this.elsewhere ?? { x, y };
    // Eyes jump rather than glide.
    this.x = damp(this.x, to.x, 9, dt); this.y = damp(this.y, to.y, 9, dt);
    this.wide = damp(this.wide, far < 220 ? 1 : 0.35, 1.5, dt);
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      const kind = Math.random();
      // Mostly short; sometimes two in a row, and sometimes the long, slow one of a cat that trusts somebody.
      this.blinkFor = kind < 0.2 ? 1.7 : 0.32;
      this.blinkIn = this.blinkFor + (kind > 0.8 ? 0.12 : 2 + Math.random() * 3.5);
      this.blink = 0;
    }
    this.blink = Math.min(1, this.blink + dt / this.blinkFor);
    // Down quickly, shut for a moment, up again.
    const t = this.blink, shut = t < 0.35 ? t / 0.35 : t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
    this.open = 1 - shut * shut * (3 - 2 * shut);
  }
}
