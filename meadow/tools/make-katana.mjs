// Models the katana of the feather level and writes it as a standard .glb file. Run: node tools/make-katana.mjs
// It stands on the end of its handle, one metre long, with the cutting edge to +z.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter expects this part of a browser.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
};
const GUARD = 0.262, FOOT = 0.268, TIP = 1;
const paint = (web) => new Color(web);

/** Collects triangles, each with colours of its own, so that edges stay crisp. */
function pieces() {
  const position = [], color = [];
  const point = (p, c) => { position.push(...p); color.push(c.r, c.g, c.b); };
  const quad = (a, b, c, d, hue) => { for (const p of [a, b, c, a, c, d]) point(p, hue); };
  const mesh = (name, look) => {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    shape.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
    shape.computeVertexNormals();
    const made = new Mesh(shape, new MeshStandardMaterial({ vertexColors: true, name, ...look }));
    made.name = name;
    return made;
  };
  return { quad, mesh, count: () => position.length / 9 };
}
/** A round piece between two heights: `size(turn)` gives x and z, `hue(turn, height)` its colour. */
function turned(out, low, high, size, hue, rows, sides) {
  const at = (j, i) => { const [x, z] = size((i / sides) * Math.PI * 2); return [x, low + ((high - low) * j) / rows, z]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) out.quad(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1), hue(((i + 0.5) / sides) * Math.PI * 2, low + ((high - low) * (j + 0.5)) / rows));
  for (const [y, up] of [[low, false], [high, true]]) for (let i = 0; i < sides; i++) {
    const a = size((i / sides) * Math.PI * 2), b = size(((i + 1) / sides) * Math.PI * 2), m = [0, y, 0], p = [a[0], y, a[1]], q = [b[0], y, b[1]];
    if (up) out.quad(m, q, p, m, hue(0, y)); else out.quad(m, p, q, m, hue(0, y));
  }
}

/* the blade: a ridge along each side, a pale tempered edge with a wavy border, and a point */
const blade = pieces();
{
  const edge = paint('#F7FAFF'), steel = paint('#B4BFCE'), back = paint('#7F8A9B');
  const ROWS = 72;
  const ring = (j) => {
    const t = j / ROWS, y = FOOT + (TIP - FOOT) * t, bend = -0.052 * t * t, wide = 0.031 - 0.007 * t, tip = Math.max(0, (t - 0.93) / 0.07);
    const rear = bend - wide * 0.5, front = rear + wide * Math.sqrt(Math.max(0.0004, 1 - tip * tip)), long = front - rear, thick = 0.0036 * (1 - 0.35 * t) * (1 - 0.8 * tip);
    const wave = 0.68 + 0.05 * Math.sin(y * 92) + 0.035 * Math.sin(y * 211 + 1), ridge = 0.3;
    const side = (x, k) => [x, y, rear + long * k];
    return [side(0, 1), side(thick * ((1 - wave) / (1 - ridge)), wave), side(thick, ridge), side(thick * 0.6, 0), side(-thick * 0.6, 0), side(-thick, ridge), side(-thick * ((1 - wave) / (1 - ridge)), wave)];
  };
  const hues = [edge, steel, back, back, back, steel, edge];
  for (let j = 0; j < ROWS; j++) { const a = ring(j), b = ring(j + 1); for (let i = 0; i < 7; i++) { const n = (i + 1) % 7; blade.quad(a[i], a[n], b[n], b[i], hues[i]); } }
}

/* the handle: ray skin under crossed silk, an iron guard with a gold rim, and gold fittings */
const handle = pieces();
{
  const silk = paint('#20233D'), fold = paint('#15172B'), skin = paint('#E6DDC8'), iron = paint('#2B2C36'), gold = paint('#D0A44C');
  const oval = (x, z) => (turn) => [Math.cos(turn) * x, Math.sin(turn) * z];
  turned(handle, 0.014, GUARD - 0.012, oval(0.0122, 0.0165), (turn, y) => {
    const v = y / 0.036, across = Math.abs(Math.sin(turn)), up = Math.abs(v - Math.floor(v) - 0.5) * 2;
    if (across * 1.25 + up < 0.62) return skin;
    return Math.abs(across * 1.25 + up - 1.15) < 0.12 ? fold : silk;
  }, 84, 28);
  turned(handle, 0, 0.016, oval(0.0136, 0.018), () => gold, 1, 24);
  turned(handle, GUARD - 0.016, GUARD - 0.003, oval(0.0136, 0.018), () => gold, 1, 24);
  turned(handle, GUARD - 0.003, GUARD + 0.004, oval(0.0385, 0.0385), () => iron, 1, 40);
  turned(handle, GUARD - 0.0018, GUARD + 0.0028, oval(0.0402, 0.0402), () => gold, 1, 40);
  turned(handle, GUARD + 0.003, GUARD + 0.034, oval(0.0052, 0.0168), () => gold, 1, 20);
}

const scene = new Scene();
scene.name = 'Katana';
scene.add(blade.mesh('Blade', { roughness: 0.25, metalness: 0.4, emissive: new Color('#8FA6D8'), emissiveIntensity: 0.28 }), handle.mesh('Handle', { roughness: 0.8, metalness: 0 }));
const file = await new GLTFExporter().parseAsync(scene, { binary: true });
writeFileSync(fileURLToPath(new URL('../public/models/katana.glb', import.meta.url)), Buffer.from(file));
console.log(`katana.glb: ${(blade.count() + handle.count()).toLocaleString('en')} triangles, ${(file.byteLength / 1024).toFixed(0)} kB`);
