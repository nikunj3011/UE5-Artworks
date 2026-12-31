// Models the slime of the feather level and writes it as a standard .glb file. Run: node tools/make-slime.mjs
// It is 1 high, stands on the ground and looks to +z. Three parts: Body, Eyes and Glints.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Scene, SphereGeometry, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter expects this part of a browser.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
};
const ROWS = 18, SIDES = 28;
/** Half its width at a height from 0 to 1: a drop that sags on the ground and has a small tip. */
const wide = (y) => {
  const sag = Math.sqrt(Math.max(0, 1 - ((Math.max(y, 0.24) - 0.24) / 0.76) ** 2.2)), foot = y < 0.24 ? 1 - ((0.24 - y) / 0.24) ** 2.6 * 0.24 : 1;
  return 0.66 * sag ** 0.86 * foot;
};
const position = [], index = [];
for (let j = 0; j <= ROWS; j++) for (let i = 0; i < SIDES; i++) {
  const y = Math.sin((j / ROWS) * Math.PI * 0.5), r = j === ROWS ? 0 : wide(y), turn = (i / SIDES) * Math.PI * 2;
  position.push(Math.cos(turn) * r, y, Math.sin(turn) * r);
  if (j < ROWS) { const a = j * SIDES + i, b = j * SIDES + ((i + 1) % SIDES); index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); }
}
const middle = position.length / 3;
position.push(0, 0, 0);
for (let i = 0; i < SIDES; i++) index.push(middle, i, (i + 1) % SIDES);
const body = new BufferGeometry();
body.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
body.setIndex(index);
body.computeVertexNormals();

/** Small eggs laid on the front of the body. */
function eggs(list) {
  const p = [], n = [], at = [];
  for (const [x, y, w, h] of list) {
    const ball = new SphereGeometry(1, 12, 9), from = ball.getAttribute('position'), r = wide(y), z = Math.sqrt(Math.max(0, r * r - x * x)), first = p.length / 3, v = new Vector3();
    for (let i = 0; i < from.count; i++) { v.fromBufferAttribute(from, i); p.push(x + v.x * w, y + v.y * h, z + v.z * 0.035); n.push(v.x, v.y, v.z); }
    for (let i = 0; i < ball.index.count; i++) at.push(first + ball.index.getX(i));
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  shape.setIndex(at);
  return shape;
}
const scene = new Scene();
scene.name = 'Slime';
for (const [name, shape, color] of [
  ['Body', body, '#6FD08C'],
  ['Eyes', eggs([[-0.2, 0.5, 0.075, 0.115], [0.2, 0.5, 0.075, 0.115], [0, 0.335, 0.075, 0.03]]), '#1B1622'],
  ['Glints', eggs([[-0.178, 0.545, 0.026, 0.036], [0.222, 0.545, 0.026, 0.036]]), '#FFFFFF'],
]) {
  if (name === 'Glints') shape.translate(0, 0, 0.022);
  const mesh = new Mesh(shape, new MeshStandardMaterial({ color, roughness: 0.3, name }));
  mesh.name = name;
  scene.add(mesh);
}
const file = await new GLTFExporter().parseAsync(scene, { binary: true });
writeFileSync(fileURLToPath(new URL('../public/models/slime.glb', import.meta.url)), Buffer.from(file));
console.log(`slime.glb: ${scene.children.reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0)} triangles, ${(file.byteLength / 1024).toFixed(0)} kB`);
