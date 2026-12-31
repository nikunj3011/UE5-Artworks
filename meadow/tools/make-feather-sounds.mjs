// Makes the sounds in public/feathers out of plain noise and tones. Run: node tools/make-feather-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
let state = 20261231;
const noise = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
};
/** Keeps what is lower than a pitch that may change from one moment to the next. */
const low = () => {
  let held = 0;
  return (value, hertz) => (held += (value - held) * (1 - Math.exp((-2 * Math.PI * hertz) / RATE)));
};
const folder = new URL('../public/feathers/', import.meta.url);
mkdirSync(folder, { recursive: true });
function save(name, sound) {
  const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const file = Buffer.alloc(44 + sound.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + sound.length * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34); file.write('data', 36); file.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => file.writeInt16LE(Math.round((v / peak) * 0.9 * 32767), 44 + i * 2));
  writeFileSync(fileURLToPath(new URL(name, folder)), file);
}

{
  // The punch: cloth and air rushing past, highest as the arm is fastest.
  const [top, foot] = [low(), low()];
  save('punch.wav', Array.from({ length: Math.round(RATE * 0.42) }, (_, i) => {
    const t = i / RATE, rush = Math.exp(-(((t - 0.17) / 0.075) ** 2)), pitch = 350 + 2600 * rush, n = top(noise(), pitch);
    return (n - foot(n, pitch * 0.35)) * rush + Math.sin(2 * Math.PI * (95 - 90 * t) * t) * Math.exp(-(((t - 0.21) / 0.05) ** 2)) * 0.25;
  }));
}
{
  // The hit: a deep blow that sinks in pitch, a crack, and then a long rustle of feathers flying off.
  const [crack, body, high, floor] = [low(), low(), low(), low()];
  let turn = 0;
  const sound = Array.from({ length: Math.round(RATE * 3.6) }, (_, i) => {
    const t = i / RATE;
    turn += (2 * Math.PI * (34 + 95 * Math.exp(-t * 9))) / RATE;
    const blow = Math.sin(turn) * Math.exp(-t * 2.6) * Math.min(1, t / 0.003);
    const flutter = 0.55 + 0.45 * Math.sin(2 * Math.PI * (17 - 3 * t) * t), n = high(noise(), 5200);
    return blow * 1.1 + crack(noise(), 3000) * 0.8 * Math.exp(-t * 16) + body(noise(), 260) * 2.2 * Math.exp(-t * 2.2) + (n - floor(n, 1500)) * flutter * Math.min(1, t / 0.12) * Math.exp(-t * 1.5) * 0.7;
  });
  for (let i = 0; i < RATE / 2; i++) sound[sound.length - 1 - i] *= i / (RATE / 2);
  save('burst.wav', sound);
}
const tones = (t, list) => list.reduce((sum, [pitch, loud, fade]) => sum + Math.sin(2 * Math.PI * pitch * t) * loud * Math.exp(-t * fade), 0);
{
  // Taking the katana: a scrape of steel that rises, and a clear ring.
  const [top, foot] = [low(), low()];
  save('take.wav', Array.from({ length: Math.round(RATE * 1.5) }, (_, i) => {
    const t = i / RATE, pitch = 2200 + 5200 * Math.min(1, t / 0.28), n = top(noise(), pitch), late = Math.max(0, t - 0.24);
    return (n - foot(n, pitch * 0.6)) * Math.min(1, t / 0.05) * Math.exp(-(((t - 0.17) / 0.12) ** 2)) * 0.9 + (t > 0.24 ? tones(late, [[2310, 0.30, 3.2], [3487, 0.22, 4.1], [5120, 0.15, 5.5], [7230, 0.08, 8]]) : 0);
  }));
}
{
  // The slash: air cut thin and high, with the steel singing behind it.
  const [top, foot] = [low(), low()];
  save('slash.wav', Array.from({ length: Math.round(RATE * 0.9) }, (_, i) => {
    const t = i / RATE, rush = Math.exp(-(((t - 0.2) / 0.06) ** 2)), pitch = 900 + 6200 * rush, n = top(noise(), pitch);
    return (n - foot(n, pitch * 0.45)) * rush * 1.3 + (t > 0.2 ? tones(t - 0.2, [[2790, 0.10, 6], [4210, 0.08, 7], [6330, 0.05, 9]]) : 0);
  }));
}
{
  // A slime bursts: a wet smack, and a bubble that rises in pitch.
  const [wet, foot] = [low(), low()];
  let turn = 0;
  save('pop.wav', Array.from({ length: Math.round(RATE * 0.38) }, (_, i) => {
    const t = i / RATE, n = wet(noise(), 1500 - 2500 * t);
    turn += (2 * Math.PI * (180 + 900 * Math.min(1, t / 0.13))) / RATE;
    return (n - foot(n, 240)) * Math.exp(-t * 17) * 1.4 + Math.sin(turn) * Math.exp(-(((t - 0.06) / 0.05) ** 2)) * 0.7;
  }));
}
{
  // The blade is enchanted: a chord that opens upward, with a shimmer over it.
  save('power.wav', Array.from({ length: Math.round(RATE * 1.9) }, (_, i) => {
    const t = i / RATE;
    let sum = 0;
    [[392, 0], [587.3, 0.09], [784, 0.18], [1174.7, 0.27], [1568, 0.36]].forEach(([pitch, late], n) => { if (t > late) sum += Math.sin(2 * Math.PI * pitch * (t - late) + 1.5 * Math.sin(2 * Math.PI * 5.5 * t)) * Math.exp(-(t - late) * 2.6) * Math.min(1, (t - late) / 0.012) * (0.5 - n * 0.06); });
    return sum + noise() * 0.05 * Math.exp(-t * 3) * Math.min(1, t / 0.1);
  }));
}
{
  // Feet on a rail: a bright scrape of metal with a hum in it. It loops without a seam.
  const long = Math.round(RATE * 1.6), fade = Math.round(RATE * 0.4), [top, foot, body] = [low(), low(), low()];
  const raw = Array.from({ length: long + fade }, (_, i) => {
    const t = i / RATE, n = top(noise(), 5200), rough = 0.7 + 0.3 * Math.sin(2 * Math.PI * 23 * t) * Math.sin(2 * Math.PI * 7.3 * t);
    return (n - foot(n, 1700)) * rough * 0.9 + body(noise(), 420) * 0.5 + (Math.sin(2 * Math.PI * 612.5 * t) * 0.05 + Math.sin(2 * Math.PI * 1377.5 * t) * 0.035) * rough;
  });
  save('rail.wav', Array.from({ length: long }, (_, i) => (i < fade ? raw[i] * Math.sqrt(i / fade) + raw[long + i] * Math.sqrt(1 - i / fade) : raw[i])));
}
{
  // The howl of the tornado: noise through a pitch that wanders, over a deep drone. The end fades into the beginning, so it loops without a seam.
  const long = RATE * 9, fade = RATE, [a, b, c, d, deep] = [low(), low(), low(), low(), low()];
  const raw = Array.from({ length: long + fade }, (_, i) => {
    const t = i / RATE, sing = 330 + 120 * Math.sin(t * 0.9) + 60 * Math.sin(t * 2.3 + 1), n = b(a(noise(), sing * 1.25), sing * 1.25);
    return (n - d(c(n, sing * 0.75), sing * 0.75)) * (0.7 + 0.3 * Math.sin(t * 1.7)) * 1.6 + deep(noise(), 85) * 1.5;
  });
  save('howl.wav', Array.from({ length: long }, (_, i) => (i < fade ? raw[i] * Math.sqrt(i / fade) + raw[long + i] * Math.sqrt(1 - i / fade) : raw[i])));
}
