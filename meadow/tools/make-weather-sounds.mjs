// Makes the sounds in public/weather out of plain noise and tones. Run: node tools/make-weather-sounds.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
let state = 20260101;
const noise = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
};
/** Keeps what is lower than `hertz`. */
const low = (hertz) => {
  const k = 1 - Math.exp((-2 * Math.PI * hertz) / RATE);
  let held = 0;
  return (value) => (held += (value - held) * k);
};

function save(name, sound) {
  const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const file = Buffer.alloc(44 + sound.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + sound.length * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34); file.write('data', 36); file.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => file.writeInt16LE(Math.round((v / peak) * 0.9 * 32767), 44 + i * 2));
  writeFileSync(fileURLToPath(new URL(`../public/weather/${name}`, import.meta.url)), file);
}

{
  // Rain: a soft hiss, a lower rush on leaves, and single drops. The end fades into the beginning, so it loops without a seam.
  const long = RATE * 8, fade = RATE;
  const [hissTop, hissFoot, rush, slow] = [low(6500), low(1400), low(700), low(0.6)];
  const raw = new Float64Array(long + fade);
  for (let i = 0; i < raw.length; i++) {
    const n = noise(), h = hissTop(n);
    raw[i] = (h - hissFoot(h)) * (0.55 + 12 * Math.abs(slow(noise()))) + rush(noise()) * 0.7;
  }
  for (let d = 0; d < 520; d++) {
    const at = Math.floor(((noise() + 1) / 2) * (raw.length - 900)), pitch = 900 + 1900 * ((noise() + 1) / 2), loud = 0.05 + 0.16 * ((noise() + 1) / 2) ** 3;
    for (let i = 0; i < 900; i++) raw[at + i] += Math.sin((2 * Math.PI * pitch * i * (1 + i / 5000)) / RATE) * Math.exp(-i / 130) * loud;
  }
  const sound = Array.from({ length: long }, (_, i) => (i < fade ? raw[i] * Math.sqrt(i / fade) + raw[long + i] * Math.sqrt(1 - i / fade) : raw[i]));
  save('rain.wav', sound);
}
{
  // Thunder: a crack, then rolls that come one after another and sink away.
  const rolls = [[0, 1, 1.1], [0.55, 0.75, 1.3], [1.3, 0.9, 1.5], [2.4, 0.5, 1.9], [3.5, 0.28, 2.0]];
  const [deep, deeper, crack, body] = [low(120), low(70), low(3200), low(420)];
  const sound = Array.from({ length: RATE * 7 }, (_, i) => {
    const t = i / RATE;
    let roll = 0;
    for (const [at, loud, long] of rolls) if (t > at) roll += loud * Math.min(1, (t - at) / 0.05) * Math.exp((-(t - at) * 2.6) / long);
    const n = noise();
    return deeper(deep(n)) * 14 * roll + body(n) * 0.9 * roll * Math.exp(-t * 0.9) + crack(noise()) * 0.55 * Math.exp(-t * 11) * Math.min(1, t / 0.004);
  });
  const last = RATE;
  for (let i = 0; i < last; i++) sound[sound.length - 1 - i] *= i / last;
  save('thunder.wav', sound);
}
{
  // Crickets: a few of them, each with its own pitch and its own beat. Every beat fits into the loop a whole number of times.
  const seconds = 8, long = RATE * seconds, sound = new Array(long).fill(0);
  for (const [pitch, chirps, pulses, loud, late] of [[4150, 14, 4, 1, 0], [4620, 11, 3, 0.6, 0.31], [3880, 17, 3, 0.45, 0.62], [5050, 9, 5, 0.3, 0.17]]) {
    for (let c = 0; c < chirps; c++) for (let p = 0; p < pulses; p++) {
      const at = Math.floor(((c + late) * (seconds / chirps) + p * 0.034) * RATE);
      for (let i = 0; i < RATE * 0.024; i++) {
        const t = i / (RATE * 0.024);
        sound[(at + i) % long] += Math.sin((2 * Math.PI * pitch * i) / RATE) * Math.sin(Math.PI * t) ** 2 * loud * (0.7 + 0.3 * (p / pulses));
      }
    }
  }
  save('crickets.wav', sound);
}
