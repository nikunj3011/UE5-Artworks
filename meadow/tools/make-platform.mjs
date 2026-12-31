// Models the floating platform of the feather level and writes it as a standard .glb file. Run: node tools/make-platform.mjs
// Its flat top is 0.75 above its lowest point and 1 from the middle to the rim. The page scales it.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Scene } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter expects this part of a browser.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
};
let state = 77;
const chance = () => ((state = (state * 16807) % 2147483647) / 2147483647);
const SIDES = 22;
const lumps = Array.from({ length: SIDES }, () => chance());
// Rows from the top down: height, how far out, how rough, colour.
const ROWS = [
  [0.75, 0, 0, '#7F9468'], [0.75, 0.52, 0.02, '#758B5E'], [0.75, 0.90, 0.02, '#6C8156'], [0.735, 1.0, 0.03, '#879A70'], [0.66, 1.01, 0.05, '#8E9199'],
  [0.52, 0.90, 0.09, '#7C808A'], [0.36, 0.66, 0.14, '#6B6F7B'], [0.18, 0.36, 0.16, '#5A5E6B'], [0, 0.05, 0, '#4C505D'],
];
const rows = ROWS.map(([y, out, rough], j) => Array.from({ length: SIDES }, (_, i) => {
  const turn = ((i + (j % 2) * 0.5) / SIDES) * Math.PI * 2, r = out * (1 + (lumps[i] - 0.5) * 0.07) + (chance() - 0.5) * rough;
  return [Math.cos(turn) * r, y + (j > 3 && j < 8 ? (chance() - 0.5) * 0.05 : 0), Math.sin(turn) * r];
}));
const position = [], color = [], hue = new Color();
const face = (a, b, c, web) => { hue.set(web).multiplyScalar(0.92 + 0.16 * chance()); for (const p of [a, b, c]) { position.push(...p); color.push(hue.r, hue.g, hue.b); } };
for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < SIDES; i++) {
  const n = (i + 1) % SIDES, a = rows[j][i], b = rows[j][n], c = rows[j + 1][i], d = rows[j + 1][n], web = ROWS[j + 1][3];
  // Every second row is turned by half a side.
  if (j % 2 === 0) { face(a, b, c, web); face(b, d, c, web); } else { face(a, d, c, web); face(a, b, d, web); }
}
const shape = new BufferGeometry();
shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
shape.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
shape.computeVertexNormals();
// The top has to look up.
if (shape.getAttribute('normal').getY(SIDES * 6) < 0) throw new Error('inside out');
const stone = new Mesh(shape, new MeshStandardMaterial({ name: 'Stone', vertexColors: true, roughness: 0.95, metalness: 0 }));
stone.name = 'Platform';
const scene = new Scene();
scene.name = 'Platform';
scene.add(stone);
const file = await new GLTFExporter().parseAsync(scene, { binary: true });
writeFileSync(fileURLToPath(new URL('../public/models/platform.glb', import.meta.url)), Buffer.from(file));
console.log(`platform.glb: ${position.length / 9} triangles, ${(file.byteLength / 1024).toFixed(0)} kB`);
