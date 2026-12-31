// Makes the three piano strings in public/feathers out of plain tones. The page plays them faster or slower for the notes between.
// Run: node tools/make-piano-sounds.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
let state = 88;
const noise = () => ((state = (state * 16807) % 2147483647) / 2147483647) * 2 - 1;

function save(name, sound) {
  const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const file = Buffer.alloc(44 + sound.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + sound.length * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34); file.write('data', 36); file.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => file.writeInt16LE(Math.round((v / peak) * 0.9 * 32767), 44 + i * 2));
  writeFileSync(fileURLToPath(new URL(`../public/feathers/${name}`, import.meta.url)), file);
}

for (const [name, pitch] of [['piano-low.wav', 110], ['piano-mid.wav', 220], ['piano-high.wav', 440]]) {
  const long = Math.round(RATE * 4.2), sound = new Float64Array(long);
  // A felted hammer: few overtones, a little sharp as those of real strings are, the high ones gone first. Two strings to a note, barely out of tune.
  for (let n = 1; n <= 9 && pitch * n < 7000; n++) for (const off of [0.9995, 1.0006]) {
    const hertz = pitch * off * n * Math.sqrt(1 + 0.0005 * n * n), loud = Math.exp(-0.62 * (n - 1)) * (n % 2 ? 1 : 0.82), quick = (2.6 + 0.9 * n) * (pitch / 220) ** 0.35, slow = (0.55 + 0.28 * n) * (pitch / 220) ** 0.45, start = n * 1.7;
    for (let i = 0; i < long; i++) {
      const t = i / RATE;
      sound[i] += Math.sin(2 * Math.PI * hertz * t + start) * loud * (0.62 * Math.exp(-t * quick) + 0.38 * Math.exp(-t * slow)) * Math.min(1, t / 0.006);
    }
  }
  // The soft knock of the key.
  let held = 0;
  for (let i = 0; i < RATE * 0.05; i++) { held += (noise() - held) * 0.12; sound[i] += held * 0.55 * Math.exp(-i / (RATE * 0.009)); }
  // A small room.
  const dry = Float64Array.from(sound);
  for (const [late, loud] of [[0.031, 0.22], [0.047, 0.18], [0.071, 0.14], [0.113, 0.10], [0.167, 0.07], [0.241, 0.045]]) { const d = Math.round(late * RATE); for (let i = d; i < long; i++) sound[i] += dry[i - d] * loud; }
  for (let i = 0; i < RATE * 0.7; i++) sound[long - 1 - i] *= i / (RATE * 0.7);
  save(name, Array.from(sound));
}
