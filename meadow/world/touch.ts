import { input } from 'clay';

/**
 * A stick and buttons for touch screens. They do what the keys do, so the meadow and the level need not know about them.
 * A drag anywhere else still looks round, also while the other thumb is on the stick.
 */
export const touch = { on: false };

/** Below this much of the way out the stick does nothing, and from `RUNS` on one runs. */
const RESTS = 0.14;
const RUNS = 0.95;

const { keyboard, stick } = input;
const ring = document.getElementById('stick') as HTMLElement;
const knob = ring.firstElementChild as HTMLElement;
const pads = document.getElementById('pads') as HTMLElement;
const menu = document.getElementById('menu') as HTMLButtonElement;
const bar = document.getElementById('bar') as HTMLElement;

/* the stick */
let thumb: number | null = null;
function push(x: number, y: number): void {
  const long = Math.hypot(x, y);
  const much = long < RESTS ? 0 : Math.min(1, long);
  const k = much > 0 ? much / long : 0;
  stick.x = x * k;
  stick.y = -y * k;
  stick.runs = long >= RUNS;
  ring.classList.toggle('runs', stick.runs);
  knob.style.transform = `translate(${stick.x * 50}px, ${-stick.y * 50}px)`;
}
function follow(event: PointerEvent): void {
  const { left, top, width, height } = ring.getBoundingClientRect();
  push((event.clientX - left - width / 2) / (width / 2), (event.clientY - top - height / 2) / (height / 2));
}
function letGo(): void {
  thumb = null;
  push(0, 0);
}
ring.addEventListener('pointerdown', (event) => {
  if (thumb !== null) return;
  thumb = event.pointerId;
  ring.setPointerCapture(thumb);
  follow(event);
});
ring.addEventListener('pointermove', (event) => event.pointerId === thumb && follow(event));
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) ring.addEventListener(end, (event) => event.pointerId === thumb && letGo());

/* the buttons: each holds down the key it stands for */
const holds = new Map<HTMLElement, number>();
function release(button: HTMLElement): void {
  holds.delete(button);
  button.classList.remove('held');
  keyboard.hold(button.dataset.key as string, false);
}
for (const button of pads.querySelectorAll('button')) {
  button.addEventListener('pointerdown', (event) => {
    if (holds.has(button)) return;
    holds.set(button, event.pointerId);
    button.setPointerCapture(event.pointerId);
    button.classList.add('held');
    keyboard.hold(button.dataset.key as string, true);
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(end, (event) => holds.get(button) === event.pointerId && release(button));
}
// A thumb that rests on them must not select text, open a menu or zoom.
for (const part of [ring, pads]) {
  part.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  part.addEventListener('contextmenu', (event) => event.preventDefault());
}
// Whoever leaves the page has let go of everything.
function rest(): void {
  letGo();
  for (const button of [...holds.keys()]) release(button);
}
addEventListener('blur', rest);
document.addEventListener('visibilitychange', () => document.hidden && rest());

/* the menu: on touch screens the bar opens and closes */
function open(on: boolean): void {
  bar.classList.toggle('open', on);
  menu.setAttribute('aria-expanded', String(on));
}
menu.addEventListener('click', () => open(!bar.classList.contains('open')));
bar.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button');
  if (!button) return;
  const { key } = button.dataset;
  if (key) {
    keyboard.hold(key, true);
    keyboard.hold(key, false);
  }
  if (touch.on) open(false);
});
addEventListener('pointerdown', (event) => event.target instanceof HTMLCanvasElement && open(false));

function show(): void {
  touch.on = true;
  document.body.classList.add('touch');
}
// Phones and tablets have them from the start, a laptop with a touch screen from the first touch on.
if (matchMedia('(pointer: coarse)').matches) show();
else addEventListener('pointerdown', (event) => event.pointerType === 'touch' && show(), { capture: true });
