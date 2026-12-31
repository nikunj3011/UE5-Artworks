// Turns the models that the film Magic Girl builds by code into standard .glb files for meadow/library/magic-girl.
// The film: https://github.com/drgoldenpants/Magic-Girl. Fetch it first (only the code and the baked meshes are needed):
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/drgoldenpants/Magic-Girl.git <folder>
//   git -C <folder> sparse-checkout set src assets
// Run: node tools/import-magic-girl.mjs <folder> [part of a name]
// It runs the film's own builders in a sandbox with a pretend graphics card and keeps the shapes. The film paints surfaces with
// shaders; here they become plain colours and a few small pictures. Left out on purpose: the girl, her black cat, the song, lettering.
// Files: metres, +y up, front towards +z.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { deflateSync, gunzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';

const [root, only = ''] = process.argv.slice(2);
if (!root || !existsSync(join(root, 'src'))) throw new Error('Give the folder of the fetched film. See the top of this file.');
const OUT = fileURLToPath(new URL('../library/magic-girl/', import.meta.url));

// ---------- the film's code in a sandbox ----------
/** Changes to the film's text that let its builders be reached. Each must fit, or the film has changed. */
const PATCHES = {
  '01_gl.js': [['class Mesh{constructor(data,sizes,index,inst,instSizes){', 'class Mesh{constructor(data,sizes,index,inst,instSizes){__meshes.push({owner:this,data,sizes,index});'],
    ['function fsq(prog,vals){', 'function fsq(prog,vals){__painted.push(vals);']],
  // Colours as they are, without the film's own tone curve.
  '03_shared.js': [['k*invTM(Math.pow(v/255,2.2))', 'k*Math.pow(v/255,2.2)']],
  '05_assets.js': [['if(!im)throw new Error(\'missing asset \'+name);', 'if(!im)return{};']],
  '33b_i_flora.js': [['const TL=[],', 'globalThis.__Kit=Kit;const TL=globalThis.__flora=[],']],
  '34f_birds.js': [['const VS_BIRD=', 'globalThis.__bird=build;const VS_BIRD=']],
  '38f_farm.js': [['const ground=(x,z)=>TAKEOFF.ground(x,z);', 'const ground=()=>0;'], ['return{src:{FS,VS,FS_S,VS_S}', 'globalThis.__farm={fences,washing,cottage,windmill,things,hens,build(k,...a){O=[];this[k](...a);return O;}};return{src:{FS,VS,FS_S,VS_S}']],
  '38l_c_deadwood.js': [[' // ---- where they lie', ' globalThis.__dead={log,stump,stone};// ---- where they lie']],
  '39b_t_trees.js': [['class Grove{', 'globalThis.__trees=models;class Grove{']],
  '39b_city_street.js': [['S.CLS=Things;', 'S.CLS=Things;globalThis.__street=()=>{S.R=rng(5150);return models();};globalThis.__box={G,box,quad,tube};']],
};
function film() {
  const constants = {};
  let next = 1;
  const gl = new Proxy({ canvas: { width: 1280, height: 720 } }, {
    get(target, key) {
      if (key in target || typeof key !== 'string') return target[key];
      if (/^[A-Z0-9_]+$/.test(key)) return (constants[key] ??= next++);
      if (key === 'checkFramebufferStatus') return () => gl.FRAMEBUFFER_COMPLETE;
      if (key === 'getProgramParameter') return (_, what) => (what === gl.ACTIVE_UNIFORMS ? 0 : true);
      if (key === 'getShaderParameter') return () => true;
      if (key === 'getParameter') return () => [0, 0, 1280, 720];
      return /^(create|get)/.test(key) ? () => ({}) : () => {};
    },
  });
  const element = () => new Proxy({ style: {} }, { get: (t, k) => (k in t ? t[k] : k === 'getContext' ? () => gl : () => element()) });
  const nothing = () => {};
  const box = {
    console: { log: nothing, warn: nothing, error: nothing }, performance, TextDecoder, TextEncoder, setTimeout: nothing, requestAnimationFrame: nothing, addEventListener: nothing,
    matchMedia: () => ({ matches: false, addEventListener: nothing }), location: { hash: '', search: '' }, navigator: { userAgent: '' }, document: element(), devicePixelRatio: 1,
    __gl: gl, __meshes: [], __painted: [],
  };
  box.window = box.self = box;
  // Some files use what later ones define; in the film they are one long script.
  for (const later of ['drawJourney', 'riderItem', 'drawObjects', 'renderShadow']) box[later] = nothing;
  vm.createContext(box, { codeGeneration: { strings: false, wasm: false } });
  for (const name of readdirSync(join(root, 'src')).filter((f) => f.endsWith('.js')).sort()) {
    let text = readFileSync(join(root, 'src', name), 'utf8');
    for (const [from, to] of PATCHES[name] ?? []) {
      if (!text.includes(from)) throw new Error(`${name} has changed: update PATCHES.`);
      text = text.replace(from, () => to);
    }
    // The player, the sound and a few acts of the rider need a real page. None of them builds a model that is wanted here.
    try { vm.runInContext(text, box, { filename: name, timeout: 20000 }); } catch { /* see above */ }
  }
  const run = (code) => vm.runInContext(code, box, { timeout: 60000 });
  run('gl=__gl');
  for (const name of ['car.bin', 'train.bin']) {
    const bytes = gunzipSync(readFileSync(join(root, 'assets', `${name}.gz`)));
    box.__bytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
    run(`ASSET[${JSON.stringify(name)}]=__bytes`);
  }
  return { run, box };
}

// ---------- small helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const web = (r, g, b) => [r, g, b].map((v) => (v / 255) ** 2.2);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const chance = (...k) => { const v = Math.sin(k.reduce((s, x, i) => s + x * [127.1, 311.7, 74.7][i], 3.3)) * 43758.5453; return v - Math.floor(v); };
const toByte = (v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

// ---------- pictures ----------
const CRC = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
function png(w, h, rgba) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    let c = -1;
    for (const b of body) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeInt32BE(~c, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13), rows = Buffer.alloc(h * (w * 4 + 1));
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(rows, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** Paints a picture: at(u, v) gives linear red, green, blue and alpha; v runs down. */
function picture(w, h, at) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b, a = 1] = at((x + 0.5) / w, (y + 0.5) / h, x, y);
    data.set([toByte(r), toByte(g), toByte(b), Math.round(255 * clamp(a))], (y * w + x) * 4);
  }
  return { w, h, data, file: png(w, h, data) };
}
const kept = {};
const once = (key, make) => (kept[key] ??= make());

/** The leaves of the city's trees: 4 x 4 fields, painted as in the film (39b_t_trees.js). The colour is how light a leaf is. */
const leafPicture = () => once('leaf', () => {
  film_.box.__painted.length = 0;
  film_.run('CTREE.paint();0');
  const cells = film_.box.__painted.filter((p) => p?.uL).slice(0, 16), S = 256, data = new Uint8Array(1024 * 1024 * 4).fill(255);
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 150, data[i + 3] = 0;
  cells.forEach(({ uL, uN }, cell) => {
    for (let n = 0; n < uN; n++) {
      const [ax, ay, turn, size, kind, light] = uL.subarray(n * 8), c = Math.cos(turn), s = Math.sin(turn), reach = size * 1.45, wide = uL[n * 8 + 5], tone0 = kind ? light : wide;
      const x0 = Math.max(0, Math.floor(((ax - reach + 1) / 2) * S)), x1 = Math.min(S - 1, Math.ceil(((ax + reach + 1) / 2) * S)), y0 = Math.max(0, Math.floor(((ay - reach + 1) / 2) * S)), y1 = Math.min(S - 1, Math.ceil(((ay + reach + 1) / 2) * S));
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const dx = ((px + 0.5) / S) * 2 - 1 - ax, dy = ((py + 0.5) / S) * 2 - 1 - ay, qx = (dx * c + dy * s) / size, qy = (-dx * s + dy * c) / size;
        if (qx < -0.35 || qx > 1.35 || Math.abs(qy) > 0.95) continue;
        const x = clamp(qx), y = Math.abs(qy), ends = Math.max(-qx, qx - 1);
        let e, vein = 0;
        if (kind === 0) e = Math.max(y - uL[n * 8 + 6] * (1 - 0.65 * x), ends);
        else if (kind === 1) { e = Math.max(y - 0.8 * x ** 0.62 * (1 - x) ** 0.92, ends); vein = y < 0.012 ? 1 : 0; }
        else if (kind === 2) {
          const gx = qx - 0.14, r = Math.hypot(gx, qy), t = Math.abs(Math.atan2(qy, gx)), lobe = (at, wd, len, k) => len * (1 - (Math.abs(t - at) / wd) ** k);
          e = Math.min((r - Math.max(0.24, lobe(0, 0.62, 0.86, 1.15), lobe(0.92, 0.5, 0.7, 1.15), lobe(1.8, 0.48, 0.46, 1.1))) * 0.62, Math.max(y - 0.012, -qx, qx - 0.3));
        } else if (kind === 3) e = Math.max(y - (0.0105 / size) * (1 - 0.5 * x), ends);
        else if (kind === 4) {
          const wd = 0.34 * (x + 0.02) ** 0.45 * (1 - x) ** 0.7, u = (qx - y * 1.25) * 7.5 + (qy > 0 ? 0.25 : 0), t = Math.abs(u - Math.floor(u) - 0.5) / 7.5;
          e = Math.max(Math.min(y - 0.03 * (1 - 0.6 * x), Math.max(t * 0.62 - 0.026, y - wd)), ends);
        } else if (kind === 5) { e = Math.max(y - 0.44 * x ** 0.55 * (1 - x) ** 0.55, ends); vein = y < 0.014 ? 1 : 0; }
        else { const r = Math.hypot(qx, qy); e = (r - (0.26 + 0.24 * Math.abs(Math.cos(Math.atan2(qy, qx) * 2.5 + uL[n * 8 + 7] * 7)))) * 0.8; vein = r < 0.08 ? -1 : 0; }
        const cover = clamp(0.5 - (e * size * S) / 2);
        if (cover <= 0) continue;
        const o = (((cell >> 2) * S + py) * 1024 + (cell % 4) * S + px) * 4, tone = toByte(clamp(tone0 * (0.86 + 0.22 * x) * (1 + 0.28 * vein)));
        for (let k = 0; k < 3; k++) data[o + k] = Math.round(data[o + k] * (1 - cover) + tone * cover);
        data[o + 3] = Math.max(data[o + 3], Math.round(255 * cover));
      }
    }
  });
  return { w: 1024, h: 1024, data, file: png(1024, 1024, data) };
});
/** A frond of a palm: across it u, along it v. */
const frondPicture = () => once('frond', () => picture(256, 512, (u, v) => {
  const s = Math.abs(u * 2 - 1), f = (v * 1 + s * 0.12) * 34, gap = Math.abs(f - Math.floor(f) - 0.5), rib = s < 0.03;
  return [...mix([0.75, 0.75, 0.75], [1, 1, 1], clamp(s)), rib || (gap < 0.34 * Math.min(1, (1.02 - s) * 3) && s < 0.98) ? 1 : 0];
}));
const stonePicture = () => once('stone', () => picture(512, 512, (u, v) => {
  const rows = 12, y = v * rows, row = Math.floor(y), n = 6, x = u * n + chance(row, 7) * 3, col = Math.floor(x), fx = x - col, fy = y - row, edge = Math.min(Math.min(fx, 1 - fx) / 3.1, Math.min(fy, 1 - fy) / 5.6);
  const id = ((col % n) + n) % n, r = chance(id, row, 11), stone = mix(mix(web(150, 136, 116), web(206, 190, 162), r), web(166, 146, 136), chance(id, row, 37) > 0.72 ? 0.7 : 0);
  return mix(web(112, 104, 92), stone, smooth(0.008, 0.03, edge)).map((c) => c * (0.9 + 0.2 * chance(Math.floor(u * 128), Math.floor(v * 128))));
}));
const strawPicture = () => once('straw', () => picture(256, 256, (u, v) => mix(web(146, 112, 58), web(232, 206, 136), 0.25 + 0.75 * chance(Math.floor(u * 200), Math.floor(v * 9 + chance(Math.floor(u * 200)) * 9)))));
const wickerPicture = () => once('wicker', () => picture(128, 128, (u, v) => {
  const x = u * 8, y = v * 8, over = (Math.floor(x) + Math.floor(y)) % 2, r = Math.sin((y % 1) * Math.PI) * (over ? 1 : 0.4);
  return mix(web(84, 54, 28), web(205, 156, 92), r);
}));
/** Cabins with balconies, one to a picture. */
const cabinPicture = () => once('cabin', () => picture(96, 96, (u, v) => {
  const y = (1 - v) * 1.45, x = u * 1.42;
  if (y < 0.15 || x < 0.05 || x > 1.37) return [0.72, 0.74, 0.76];
  if (y < 0.7) return y > 0.64 ? [0.7, 0.72, 0.74] : [0.2, 0.27, 0.3];
  return x > 0.2 && x < 1.05 && y < 1.28 ? [0.03, 0.045, 0.055] : [0.4, 0.4, 0.4];
}));
const windowPicture = () => once('window', () => picture(64, 64, (u, v) => (Math.abs(u - 0.5) < 0.3 && Math.abs(v - 0.5) < 0.23 ? [0.03, 0.045, 0.055] : [1, 1, 1])));
const panePicture = () => once('pane', () => picture(64, 64, (u, v) => (Math.min(u, 1 - u, v, 1 - v) < 0.05 ? [0.75, 0.76, 0.78] : [0.03, 0.045, 0.055])));
const stripePicture = () => once('stripe', () => picture(64, 8, (u) => (u < 0.5 ? [0.36, 0.05, 0.045] : [0.55, 0.51, 0.42])));
const wheelPicture = () => once('wheel', () => picture(128, 128, (u, v) => {
  const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x) * 0.7958, spoke = Math.abs(a - Math.floor(a) - 0.5) < 0.17 / Math.max(r, 0.2);
  return spoke || r < 0.24 || r > 0.8 ? [0.34, 0.35, 0.38] : [0.012, 0.012, 0.012];
}));
/** Front (1) or back (-1) of a car: lamps, grille and a plate without letters. */
const facePicture = (side, paint) => once(`face${side}${paint}`, () => picture(256, 160, (u, v) => {
  const x = u * 2.3 - 1.15, y = 0.6 - v * 1.4, a = Math.abs(x), inside = (cx, cy, w, h) => Math.abs(cx) < w && Math.abs(cy) < h;
  if (side > 0) {
    const yy = y - 0.035 * smooth(0.45, 1, a);
    if (inside(a - 0.8, yy, 0.235, 0.058)) return Math.min(Math.hypot((a - 0.73) * 0.92, yy + 0.01), Math.hypot((a - 0.87) * 0.92, yy + 0.01)) < 0.04 || Math.abs(yy - 0.04) < 0.012 ? [1, 0.95, 0.85] : [0.16, 0.16, 0.17];
    if (inside(x, y + 0.275, 0.27, 0.052)) return [0.5, 0.5, 0.5];
    if (inside(x, y + 0.155, 0.5 - 0.25 * (y + 0.155), 0.085)) return ((y + 2) * 24) % 1 < 0.45 ? [0.17, 0.175, 0.19] : [0.01, 0.01, 0.01];
    if (inside(x, y + 0.36, 0.62, 0.05)) return [0.01, 0.01, 0.01];
  } else {
    if (inside(a - 0.8, y, 0.21, 0.06)) return Math.abs(y) < 0.03 ? [0.9, 0.05, 0.03] : [0.3, 0.012, 0.01];
    if (inside(x, y + 0.24, 0.27, 0.055)) return [0.5, 0.5, 0.5];
    if (inside(x, y, 0.8, 0.012)) return [0.6, 0.03, 0.02];
    if (inside(x, y + 0.6, 0.72, 0.09)) return [0.012, 0.012, 0.012];
  }
  return paint;
}));
const busPicture = () => once('bus', () => picture(1024, 256, (u, v) => {
  const x = u * 11.4 - 5.7, y = v * -3.2 + 3.2, red = [0.3, 0.025, 0.03], cream = [0.52, 0.5, 0.45], post = (((x + 5.05) % 1.35) + 1.35) % 1.35;
  const door = (x > 3.95 + 0.18 && x < 5.22) || (x > -0.75 && x < 0.62);
  if (door && y > 0.4 && y < 2.46) return Math.min(Math.abs(x - 4.67), Math.abs(x + 0.065)) < 0.03 || y < 0.5 ? [0.02, 0.02, 0.022] : [0.05, 0.06, 0.07];
  if (y > 1.17 && y < 2.46 && x > -5.05 && x < 5.12) return post > 0.035 && post < 1.315 ? [0.05, 0.06, 0.07] : [0.02, 0.02, 0.022];
  return y > 2.56 || Math.abs(y - 1.135) < 0.035 ? cream : red;
}));

// ---------- materials ----------
// A name before ':' picks the kind; what follows makes it another material of that kind.
const KINDS = {
  Paint: { rough: 0.55 }, Matt: { rough: 0.95 }, Satin: { rough: 0.35, metal: 0.1 }, Metal: { rough: 0.35, metal: 0.85 }, Glass: { rough: 0.08, metal: 0 },
  Rubber: { rough: 0.9 }, Cloth: { rough: 0.95 }, Leaves: { rough: 0.85, picture: leafPicture, cut: true }, Frond: { rough: 0.8, picture: frondPicture, cut: true },
  Stone: { rough: 0.95, picture: stonePicture }, Straw: { rough: 1, picture: strawPicture }, Wicker: { rough: 0.9, picture: wickerPicture },
  Cabins: { rough: 0.5, picture: cabinPicture }, Windows: { rough: 0.45, picture: windowPicture }, Panes: { rough: 0.15, picture: panePicture },
  Stripes: { rough: 0.95, picture: stripePicture }, Wheel: { rough: 0.35, metal: 0.3, picture: wheelPicture }, Bus: { rough: 0.3, picture: busPicture },
  Front: { rough: 0.3 }, Back: { rough: 0.3 }, Glow: { rough: 1 },
};
const glow = (c) => { const top = Math.max(...c, 1e-3), q = c.map((v) => Math.round((v / top) * 12) / 12); return `Glow:${q.map((v) => v.toFixed(2)).join(' ')}`; };

// ---------- a model: triangles by material, in named parts ----------
class Model {
  constructor() { this.parts = new Map(); }
  /** v: three corners { p, n, c, t }. The winding is made to agree with the normals. */
  tri(part, material, a, b, c) {
    const face = cross(sub(b.p, a.p), sub(c.p, a.p));
    if (Math.hypot(...face) < 1e-12) return;
    if (dot(face, a.n) + dot(face, b.n) + dot(face, c.n) < 0 && !/^(Leaves|Frond)/.test(material)) [b, c] = [c, b];
    let list = this.parts.get(part);
    if (!list) this.parts.set(part, (list = new Map()));
    let corners = list.get(material);
    if (!corners) list.set(material, (corners = []));
    corners.push(a, b, c);
  }
  each(fn) { for (const list of this.parts.values()) for (const corners of list.values()) for (const v of corners) fn(v); return this; }
  /** Turns by half and scales, so that the front looks towards +z and the unit is the metre. */
  place({ scale = 1, turn = 0, move = [0, 0, 0] } = {}) {
    const c = Math.cos(turn), s = Math.sin(turn), done = new Set();
    return this.each((v) => {
      if (done.has(v)) return;
      done.add(v);
      v.p = [(c * v.p[0] + s * v.p[2]) * scale + move[0], v.p[1] * scale + move[1], (-s * v.p[0] + c * v.p[2]) * scale + move[2]];
      v.n = [c * v.n[0] + s * v.n[2], v.n[1], -s * v.n[0] + c * v.n[2]];
    });
  }
  bounds() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [part, group] of this.parts) { const off = this.pivots?.[part] ?? [0, 0, 0]; for (const corners of group.values()) for (const v of corners) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v.p[k] + off[k]); hi[k] = Math.max(hi[k], v.p[k] + off[k]); } } return { lo, hi }; }
  /** Puts the middle over the origin and the lowest point on the ground. */
  ground(y = true) { const { lo, hi } = this.bounds(); return this.place({ move: [-(lo[0] + hi[0]) / 2, y ? -lo[1] : 0, -(lo[2] + hi[2]) / 2] }); }
}

function weld(corners, simplify) {
  const ids = new Map(), verts = [], index = [];
  for (const v of corners) {
    const n = Math.hypot(...v.n) > 1e-6 ? unit(v.n) : [0, 1, 0], key = [...v.p.map((x) => Math.round(x * 1e4)), ...n.map((x) => Math.round(x * 100)), ...v.c.map((x) => Math.round(x * 500)), ...(v.t ?? []).map((x) => Math.round(x * 2000))].join();
    let id = ids.get(key);
    if (id === undefined) { ids.set(key, (id = verts.length)); verts.push({ ...v, n }); }
    index.push(id);
  }
  let out = Uint32Array.from(index);
  if (simplify) {
    const p = new Float32Array(verts.flatMap((v) => v.p)), extra = new Float32Array(verts.flatMap((v) => [...v.n, ...v.c]));
    [out] = MeshoptSimplifier.simplifyWithAttributes(out, p, 3, extra, 6, [0.4, 0.4, 0.4, 1, 1, 1], null, Math.floor((out.length / 3) * simplify) * 3, 0.002);
    const used = new Map(), left = [];
    out = out.map((i) => { if (!used.has(i)) { used.set(i, left.length); left.push(verts[i]); } return used.get(i); });
    return { verts: left, index: out };
  }
  return { verts, index: out };
}

function glb(name, model, simplify) {
  const chunks = [], json = {
    asset: { version: '2.0', generator: 'meadow/tools/import-magic-girl.mjs', copyright: 'Shape from Magic Girl by drgoldenpants, https://github.com/drgoldenpants/Magic-Girl' },
    scene: 0, scenes: [{ name, nodes: [0] }], nodes: [{ name, children: [] }], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [],
  };
  let size = 0, triangles = 0;
  const view = (bytes, target) => {
    const pad = (4 - (bytes.byteLength % 4)) % 4;
    json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.byteLength, ...(target && { target }) });
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), Buffer.alloc(pad));
    size += bytes.byteLength + pad;
    return json.bufferViews.length - 1;
  };
  const accessor = (array, type, componentType, count, more, target = 34962) => json.accessors.push({ bufferView: view(array, target), type, componentType, count, ...more }) - 1;
  const materials = new Map(), images = new Map();
  const material = (key) => {
    if (materials.has(key)) return materials.get(key);
    const [kind, rest] = key.split(':'), k = KINDS[kind], m = { name: key.replace(/[: .]+/g, '-'), doubleSided: true, pbrMetallicRoughness: { roughnessFactor: k.rough, metallicFactor: k.metal ?? 0 } };
    const image = kind === 'Front' || kind === 'Back' ? facePicture(kind === 'Front' ? 1 : -1, rest.split(' ').map(Number)) : k.picture?.();
    if (image) {
      if (!images.has(image)) {
        (json.images ??= []).push({ mimeType: 'image/png', bufferView: view(image.file) });
        (json.samplers ??= [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]);
        (json.textures ??= []).push({ sampler: 0, source: json.images.length - 1 });
        images.set(image, json.textures.length - 1);
      }
      m.pbrMetallicRoughness.baseColorTexture = { index: images.get(image) };
    }
    if (k.cut) Object.assign(m, { alphaMode: 'MASK', alphaCutoff: 0.4 });
    if (kind === 'Glow') m.emissiveFactor = rest.split(' ').map(Number);
    materials.set(key, json.materials.push(m) - 1);
    return materials.get(key);
  };
  for (const [part, list] of model.parts) {
    const primitives = [];
    for (const [key, corners] of list) {
      const { verts, index } = weld(corners, simplify), n = verts.length, p = new Float32Array(verts.flatMap((v) => v.p)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      p.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x); });
      const attributes = {
        POSITION: accessor(p, 'VEC3', 5126, n, { min: lo, max: hi }), NORMAL: accessor(new Float32Array(verts.flatMap((v) => v.n)), 'VEC3', 5126, n),
        COLOR_0: accessor(new Uint16Array(verts.flatMap((v) => [...v.c.map((c) => Math.round(65535 * clamp(c))), 65535])), 'VEC4', 5123, n, { normalized: true }),
      };
      const mat = material(key);
      if (json.materials[mat].pbrMetallicRoughness.baseColorTexture) attributes.TEXCOORD_0 = accessor(new Float32Array(verts.flatMap((v) => v.t ?? [0, 0])), 'VEC2', 5126, n);
      primitives.push({ attributes, material: mat, indices: accessor(n > 65535 ? index : new Uint16Array(index), 'SCALAR', n > 65535 ? 5125 : 5123, index.length, {}, 34963) });
      triangles += index.length / 3;
    }
    json.nodes[0].children.push(json.nodes.push({ name: part, mesh: json.meshes.push({ name: part, primitives }) - 1, ...(model.pivots?.[part] && { translation: model.pivots[part] }) }) - 1);
  }
  json.buffers.push({ byteLength: size });
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0, 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + size, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16, 'latin1');
  mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4, 'latin1');
  return { bytes: Buffer.concat([head, text, mid, ...chunks]), triangles };
}

// ---------- what the film's surfaces become here ----------
const film_ = film();
const { run, box } = film_;
const WHITE = [1, 1, 1];
const at = (v, o) => [v[o], v[o + 1], v[o + 2]];
/** Goes over an interleaved list. look(o) gives { part, m: material, c, t } for the corner that begins at o, judged by the first corner of a triangle. */
function read(model, v, stride, index, look, normal = 3) {
  const n = index ? index.length : v.length / stride;
  for (let i = 0; i + 2 < n; i += 3) {
    const o = [0, 1, 2].map((k) => (index ? index[i + k] : i + k) * stride), first = look(o[0], o[0], o);
    if (!first) continue;
    const corners = o.map((q) => { const l = look(q, o[0], o) ?? first; return { p: l.p ?? at(v, q), n: l.n ?? at(v, q + normal), c: l.c ?? WHITE, t: l.t }; });
    model.tri(first.part ?? 'Body', first.m, ...corners);
  }
  return model;
}

function raceCar() {
  box.__meshes.length = 0;
  run('buildCar();0');
  const { data, index } = box.__meshes[0], names = run('CARM'), table = run('CARMT');
  return read(new Model(), data, 17, index, (o, f) => {
    const name = names[Math.round(data[f + 6]) - 50], [c, rough, shine] = table[name];
    if (name === 'LAMP' || name === 'STRIP') return { m: glow([1, 0.12, 0.05]), c };
    return { m: /METAL|STEEL/.test(name) || shine > 0.2 && !/PAINT/.test(name) ? 'Metal' : /RUBBER|RING/.test(name) ? 'Rubber' : name === 'GLASS' ? 'Glass' : rough < 0.45 || /PAINT/.test(name) ? 'Satin' : 'Paint', c };
  }).place({ turn: Math.PI }).ground();
}
function train() {
  const names = run('ITM'), table = run('ITP');
  const baked = run(`(()=>{const m=hsMesh('train.bin'),a=m.att;return{pos:m.pos,nrm:m.nrm,kind:a[6],idx:m.idx,sym:m.head.sym};})()`);
  const { pos, nrm, kind, idx, sym } = baked, model = new Model();
  const corner = (i, s, c) => ({ p: [pos[i * 3] * s, pos[i * 3 + 1], pos[i * 3 + 2]], n: [nrm[i * 3] * s, nrm[i * 3 + 1], nrm[i * 3 + 2]], c });
  for (let i = 0; i < idx.length; i += 3) for (const s of i < sym ? [1, -1] : [1]) {
    const name = names[kind[idx[i]]], q = table[name];
    if (!q) continue;
    const c = web(q[0], q[1], q[2]);
    model.tri('Train', name === 'FIRE' || name === 'LAMPW' ? glow(name === 'FIRE' ? [1, 0.4, 0.1] : [1, 0.9, 0.7]) : name === 'PANE' ? 'Glass' : q[4] > 0.2 ? 'Metal' : q[3] < 0.4 ? 'Satin' : 'Paint', ...[0, 1, 2].map((k) => corner(idx[i + k], s, c)));
  }
  return model.place({ turn: Math.PI }).ground();
}
function airliner() {
  const { v, I } = run('PLANEBODY.build()'), model = new Model(), sea = [0.012, 0.105, 0.165], gold = [0.62, 0.33, 0.075], coral = [0.62, 0.115, 0.06];
  const livery = ([, y, z]) => {
    const wave = 0.62 * clamp((z + 7) / 19) ** 2.1 * 3.3 - 0.8 + 0.1 * Math.sin(z * 0.55), b = y - wave;
    if (z > -8 && b < 0) return sea;
    if (z > -8 && z < 12 && b < 0.09) return gold;
    return y < -0.86 ? [0.34, 0.37, 0.42] : [0.6, 0.61, 0.63];
  };
  const flat = { 1: [0.36, 0.38, 0.42], 2: [0.8, 0.8, 0.82], 3: sea.map((x) => x * 1.15), 4: [0.42, 0.42, 0.44], 5: [0.6, 0.55, 0.5], 6: [0.026, 0.03, 0.04], 8: [0.36, 0.38, 0.42], 9: [0.4, 0.41, 0.43], 10: [0.4, 0.42, 0.46], 11: [0.05, 0.05, 0.055], 12: [0.62, 0.63, 0.65], 13: [0.03, 0.03, 0.03], 14: [0.13, 0.13, 0.13] };
  read(model, v, 9, I, (o, f) => {
    const packed = Math.round(v[f + 8]), kind = packed % 32, group = Math.floor(packed / 32), p = at(v, o);
    const c = kind === 0 ? livery(p) : kind === 7 ? (p[1] > 3 && Math.hypot(p[2] - 10.95 - (p[1] - 1.2) * 0.52, p[1] - 3.95) < 0.78 ? gold : sea) : flat[kind] ?? [0.4, 0.4, 0.42];
    return { part: group === 3 ? 'Fans' : 'Body', m: [2, 5].includes(kind) ? 'Metal' : 'Satin', c };
  });
  // The film draws the windows with a shader. Here they are small plates that lie on the skin.
  const skin = run('PLANEBODY.skin'), height = (z, y) => { let a = 0, b = Math.PI; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (skin(z, m)[1] > y) a = m; else b = m; } return (a + b) / 2; };
  const plate = (z, y, w, h, side, m, c) => {
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = skin(z + i * w, height(z + i * w, y + j * h)), e = skin(z + i * w, height(z + i * w, y + j * h + 0.02)), n = unit(cross([0, 0, 1], sub(e, q))), out = n[0] < 0 ? n.map((x) => -x) : n; return { p: [(q[0] + out[0] * 0.012) * side, q[1] + out[1] * 0.012, q[2]], n: [out[0] * side, out[1], 0], c }; });
    model.tri('Windows', m, ring[0], ring[1], ring[2]); model.tri('Windows', m, ring[0], ring[2], ring[3]);
  };
  const doors = { 0: [-10.4, -5.07, 3.47, 8.27], 1: [-4.933, 1.2] };
  for (const side of [1, -1]) {
    for (const [deck, y, z0, z1] of [[1, 1.02, -9.33, 6.93], [0, 0.09, -11.2, 9.33]]) for (let z = Math.ceil(z0 / 0.2667) * 0.2667 + 0.133; z < z1; z += 0.2667) if (doors[deck].every((d) => Math.abs(z - d) > 0.37)) plate(z, y, 0.066, 0.09, side, 'Glass', [0.035, 0.045, 0.055]);
    for (const [z, y, w, h] of [[-13.45, 0.52, 0.17, 0.1], [-13.05, 0.68, 0.17, 0.13], [-12.65, 0.76, 0.16, 0.13]]) plate(z, y, w, h, side, 'Glass', [0.03, 0.035, 0.045]);
  }
  return model.place({ turn: Math.PI, scale: 2 });
}
function ship(kind) {
  const made = run(`SHIPKIT.${kind}(1)`), model = new Model(), bottom = made.hb?.[0] ?? 0.5;
  for (const [key, part] of [['b', 'Body'], ['f', 'Details'], ['mv', 'Moving']]) {
    if (!made[key]) continue;
    const mesh = meshOf(made[key]);
    if (!mesh) continue;
    const { data: v, index } = mesh;
    read(model, v, 14, index, (o, f, tri) => {
      const m = Math.round(v[f + 10]), u = [v[o + 6], v[o + 7]], size = [v[f + 8], v[f + 9]], c = web(...at(v, o + 11).map((x) => x * 255));
      // Letters, gulls and dolphins stay out, and so does the anchor chain, which only its shader puts in place.
      if ([9, 12, 19].includes(m) || size[1] === 77) return null;
      if (m === 1) return { part: 'Hull', m: 'Paint', c: tri.reduce((s, q) => s + v[q + 1], 0) / 3 < bottom ? [0.2, 0.036, 0.026] : c };
      if (m === 17) return { part, m: glow(c) };
      if (m === 5) return { part, m: 'Cabins', t: [u[0] / 1.42, -u[1] / 1.45] };
      if (m === 6 && size[0] > 0) return { part, m: 'Windows', c, t: [u[0] / size[0], -u[1] / size[1]] };
      if (m === 4) return size[0] > 0 ? { part, m: 'Panes', t: [u[0] / size[0], -u[1] / size[1]] } : { part, m: 'Glass', c: [0.03, 0.04, 0.05] };
      return { part, m: m === 11 || m === 13 ? 'Cloth' : m === 14 || m === 10 ? 'Satin' : m === 2 ? 'Matt' : 'Paint', c };
    });
  }
  // Rails and ropes are lines in the film; here they are thin rods with three sides.
  const lines = made.w && meshOf(made.w);
  if (lines) for (let o = 0; o + 44 <= lines.data.length; o += 44) {
    const v = lines.data, a = at(v, o), b = at(v, o + 22);
    // Ropes that lead away from the ship stay out.
    if (Math.max(Math.abs(a[0]), Math.abs(b[0])) > made.L / 2 + 4) continue;
    const t = unit(sub(b, a)), x = unit(cross(Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t)), y = cross(t, x), r = Math.max(v[o + 7], 0.012), c = web(...at(v, o + 8).map((q) => q * 255));
    const ring = [0, 1, 2].map((k) => { const h = (k / 3) * Math.PI * 2; return x.map((q, i) => q * Math.cos(h) + y[i] * Math.sin(h)); }), corner = (p, n) => ({ p: p.map((q, i) => q + n[i] * r), n, c });
    ring.forEach((n, k) => { const m = ring[(k + 1) % 3]; model.tri('Rails', 'Paint', corner(a, n), corner(b, n), corner(b, m)); model.tri('Rails', 'Paint', corner(a, n), corner(b, m), corner(a, m)); });
  }
  return model.place({ turn: -Math.PI / 2, scale: 2 });
}
const meshOf = (mesh) => box.__meshes.find((m) => m.owner === mesh);

const FARM = (v) => (o, f) => {
  const m = Math.round(v[f + 9]), c = at(v, o + 6), tone = v[f + 8];
  if (m === 5) { const sd = Math.floor(tone * 61), base = tone > 0.92 ? web(226, 220, 206) : tone < 0.05 ? web(58, 52, 50) : tone > 0.7 ? web(160, 128, 92) : web(128, 112, 94); return { m: 'Matt', c: base.map((x) => x * (0.8 + 0.4 * chance(sd))) }; }
  if (m === 6) return { m: 'Matt', c: web(150, 134, 110) };
  if (m === 7) return { m: 'Stone', t: [c[0] * 8 * 0.5, -c[1] * 8 * 0.47] };
  if (m === 16) return tone > 0.5 ? { m: 'Stone', t: [c[0] * 4, -c[1] * 4] } : { m: 'Matt', c: web(228, 218, 196) };
  if (m === 11) return { m: 'Straw', t: [c[0], c[1] * 2.5] };
  if (m === 12) return { m: 'Straw', t: [c[0], c[1]] };
  if (m === 13) return { m: 'Wicker', t: [c[0] * 4, c[1] * 1.4] };
  const plain = c.map((x) => x ** 2.2);
  return { m: m === 4 ? 'Metal' : m === 3 ? 'Glass' : m === 2 ? 'Cloth' : 'Matt', c: m === 4 ? web(164, 164, 160) : m === 3 ? [0.06, 0.05, 0.04] : m === 9 ? plain.map((x) => x * (0.85 + 0.3 * chance(Math.floor(f / 360)))) : plain };
};
const farm = (name, ...more) => { box.__more = more; return run(`__farm.build(${JSON.stringify(name)},...__more)`); };
const farmModel = (v) => read(new Model(), v, 10, null, FARM(v));
function windmill() {
  // Built at two moments: what has moved between them is the sails.
  const a = farm('windmill', 7705), b = farm('windmill', 7760), look = FARM(a), model = new Model(), base = [3.9, 0, -41];
  read(model, a, 10, null, (o, f) => { let moved = 0; for (let i = f; i < f + 30; i += 10) for (let k = 0; k < 3; k++) moved = Math.max(moved, Math.abs(a[i + k] - b[i + k])); return { ...look(o, f), part: moved > 1e-4 ? 'Sails' : 'Tower' }; });
  model.place({ move: base.map((x) => -x) });
  // The sails get their own middle, so that a game can turn them about it. They stand 24 cm farther out than in the film, where their tips cut the wall and the windows.
  const n = unit([-0.27, 0, 0.96]), hub = [n[0] * 1.35, 6.85, n[2] * 1.35], turn = -Math.atan2(n[0], n[2]);
  model.place({ turn });
  const c = Math.cos(turn), s = Math.sin(turn), h = [c * hub[0] + s * hub[2], hub[1], -s * hub[0] + c * hub[2] + 0.24], seen = new Set();
  for (const corners of model.parts.get('Sails')?.values() ?? []) for (const v of corners) if (!seen.has(v)) { seen.add(v); v.p = sub(v.p, [h[0], h[1], h[2] - 0.24]); }
  model.pivots = { Sails: h };
  return model;
}
/** Parts a list of loose things into heaps that stand apart from each other on the ground. */
function heaps(v, stride, gap) {
  const n = v.length / stride / 3, up = Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, cells = new Map();
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const o = (t * 3 + k) * stride, x = Math.floor(v[o] / gap), z = Math.floor(v[o + 2] / gap);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = cells.get(`${x + i},${z + j}`); if (q !== undefined) up[find(q)] = find(t); }
    cells.set(`${x},${z}`, t);
  }
  const lists = new Map();
  for (let t = 0; t < n; t++) { const r = find(t); if (!lists.has(r)) lists.set(r, []); for (let i = t * 3 * stride; i < (t + 1) * 3 * stride; i++) lists.get(r).push(v[i]); }
  return [...lists.values()].sort((a, b) => b.length - a.length);
}

/** The things of the city's streets. paint: the colour of what the film paints anew for every copy. */
function street(g, { paint = [0.33, 0.018, 0.022], cloth = [0.42, 0.055, 0.045] } = {}) {
  const v = g.v;
  return read(new Model(), v, 10, g.I, (o, f, tri) => {
    const m = Math.round(v[f + 9]), c = at(v, o + 6);
    switch (m) {
      case 1: return { m: 'Matt', c: c.map((x) => x * 1.6) };
      case 2: return { m: glow(at(v, f + 6)), c: WHITE };
      case 3: return { m: 'Satin', c: v[f + 6] > 0.5 ? c.map((x, i) => x * paint[i]) : c };
      case 4: return { m: Math.max(...c) > 0.25 ? 'Metal' : 'Satin', c };
      case 5: return { m: 'Cloth', c: c.map((x, i) => x * cloth[i]) };
      case 8: return { m: glow([1, 0.72, 0.42]), c: [0.4, 0.3, 0.2] };
      case 9: return { m: 'Wheel', t: [c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5] };
      case 10: return { m: 'Cloth', c: [0.56, 0.51, 0.41].map((x) => x * (0.85 + 0.15 * c[0])) };
      case 11: case 17: return { m: 'Stripes', t: [c[0] / 0.6, 0.5] };
      case 12: return { m: 'Matt', c: c.map((x, i) => x * [0.36, 0.15, 0.08][i]) };
      case 13: {
        const end = v[f + 8];
        return Math.abs(end) < 1.5 ? { m: 'Satin', c: paint } : { m: `${end > 0 ? 'Front' : 'Back'}:${paint.join(' ')}`, t: [clamp((c[0] + 1.15) / 2.3, 0.004, 0.996), clamp((0.6 - c[1]) / 1.4, 0.004, 0.996)] };
      }
      case 14: return { m: 'Glass', c: [0.03, 0.036, 0.046] };
      case 15: return { m: 'Matt', c: [0.03, 0.035, 0.032] };
      case 16: {
        const end = tri.every((q) => Math.abs(v[q + 5]) > 0.75), p = at(v, o);
        // The two ends have no picture of their own: glass where the windscreen is, paint below it.
        if (end) { const y = tri.reduce((s, q) => s + v[q + 1], 0) / 3; return y > 1.15 && y < 2.45 ? { m: 'Glass', c: [0.04, 0.05, 0.06] } : { m: 'Satin', c: y > 2.45 ? [0.52, 0.5, 0.45] : [0.3, 0.025, 0.03] }; }
        return { m: 'Bus', t: [clamp((p[2] + 5.7) / 11.4), clamp(1 - p[1] / 3.2, 0, 0.99)] };
      }
      default: return { m: 'Paint', c };
    }
  });
}
/** Trees and plants of the city: cards of leaves round the twigs. */
function plant(g, { bloom = [0.62, 0.06, 0.09], bark = [0.105, 0.09, 0.068] } = {}) {
  const v = g.v;
  return read(new Model(), v, 17, g.I, (o, f) => {
    const kind = Math.round(v[f + 12]), h = v[f + 11], p = at(v, o).map((x, i) => x + v[o + 6 + i]), t = [v[o + 9], v[o + 10]], light = 0.65 + 0.45 * v[o + 13];
    const leaf = (c) => ({ part: 'Leaves', m: 'Leaves', p, t, c: c.map((x) => clamp(x * 1.9 * light)) });
    if (kind === 0 || kind === 4) return { part: 'Wood', m: 'Matt', c: (kind ? [0.15, 0.11, 0.07] : bark).map((x) => x * (kind ? 0.75 + 0.5 * Math.round((v[o + 10] * 3.4) % 1) : 1)) };
    if (kind === 1) return leaf(mix([0.036, 0.076, 0.021], [0.07, 0.114, 0.023], h));
    if (kind === 2) return leaf(mix([0.03, 0.066, 0.035], [0.066, 0.104, 0.038], h));
    if (kind === 3) return { part: 'Leaves', m: 'Frond', t: [t[0] * 0.5 + 0.5, t[1]], c: mix([0.04, 0.078, 0.024], [0.085, 0.105, 0.032], h * h).map((x) => x * 1.7) };
    if (kind === 5) return { part: 'Leaves', m: 'Matt', c: [0.012, 0.028, 0.014] };
    if (kind === 7) return { part: 'Fruit', m: 'Leaves', p, t, c: [0.86, 0.31, 0.02] };
    return { part: 'Blossoms', m: 'Leaves', p, t, c: mix(bloom, [0.8, 0.5, 0.55], h * 0.35) };
  });
}
function wild({ o }) {
  const N = run('OLDWOOD.NV'), v = o.v;
  return read(new Model(), v, N, o.I.flatMap((t) => t.slice(1)), (q, f) => {
    const kind = Math.round(v[f + 11]), shade = 0.55 + 0.45 * v[q + 3], moss = smooth(0.35, 0.85, v[q + 7] * 0.7 + 0.45 * v[q + 5]);
    const base = kind === 5 ? [0.2, 0.195, 0.18] : kind === 3 ? [0.3, 0.2, 0.11] : kind === 4 ? [0.075, 0.05, 0.032] : [0.105, 0.082, 0.06];
    return { m: 'Matt', c: mix(base, [0.075, 0.115, 0.024], kind === 3 ? moss * 0.4 : moss).map((x) => x * shade) };
  }, 4);
}
function bird(name) {
  const { mk, W } = run(`__bird(${JSON.stringify(name)})`), v = mk.v, long = run(`({gull:.40,gannet:.46,puffin:.50})[${JSON.stringify(name)}]`), span = { gull: 0.7, gannet: 0.92, puffin: 0.4 }[name];
  // Gliding: the wings are laid along their bones as in the film's shader.
  const wing = (o) => {
    const i = (o / 10) * 4, s = W[i + 1], u = W[i + 2], up1 = 0.22, up2 = 0.1, p = at(v, o), n = at(v, o + 3);
    const A = [s * 0.03, 0.016, -0.13 * long], D1 = [s * Math.cos(up1) * Math.cos(-0.3), Math.sin(up1) * Math.cos(-0.3), Math.sin(-0.3)], D2 = [s * Math.cos(up2) * Math.cos(0.26), Math.sin(up2) * Math.cos(0.26), Math.sin(0.26)], B = A.map((q, k) => q + D1[k] * 0.215);
    const k = smooth(0.36, 0.54, u), d = unit(mix(D1, D2, k)), c = u < 0.45 ? mix(A, B, u / 0.45) : B.map((q, j) => q + (D2[j] * 0.275 * (u - 0.45)) / 0.55), lean = up1 + (up2 - up1) * k, up = unit([-s * Math.sin(lean), Math.cos(lean), 0]);
    let b = unit(cross(d, up).map((q) => q * -s));
    if (b[2] < 0) b = b.map((q) => -q);
    return { p: c.map((q, j) => q + b[j] * p[2] + up[j] * p[1]), n: unit(up.map((q, j) => q * W[i + 3] + b[j] * n[2] * 0.3)) };
  };
  return read(new Model(), v, 10, mk.i, (o, f) => {
    const part = Math.round(W[(f / 10) * 4]), c = at(v, o + 6);
    if (part === 3) return null;
    return part === 2 ? { part: W[(f / 10) * 4 + 1] > 0 ? 'WingRight' : 'WingLeft', m: 'Matt', c, ...wing(o) } : { part: part === 1 ? 'Head' : 'Body', m: 'Matt', c };
  }).place({ turn: Math.PI, scale: span * 2 });
}
function cat(pose, coat) {
  const { v, I } = run(`CCAT.${pose}()`), walk = pose === 'walk';
  return read(new Model(), v, 13, I, (o) => {
    const kind = Math.round(v[o + 6]), [x, y, z] = at(v, o);
    if (kind === 2) { const r = Math.hypot(v[o + 7], v[o + 8]); return { part: 'Eyes', m: 'Glass', c: Math.hypot(v[o + 7] * 1.9, v[o + 8] * 0.62) < 0.38 || r > 0.85 ? [0.004, 0.004, 0.004] : [0.42, 0.42, 0.07] }; }
    const stripe = 0.5 + 0.5 * Math.sin((walk ? z : y * 0.8 - z * 0.35) * 150 + Math.abs(x) * 30), low = y < 0.045 || (walk ? y < 0.18 && z > -0.2 : z > 0.03 && Math.abs(x) < 0.025 && y > 0.07 && y < 0.28);
    return { part: 'Body', m: 'Matt', c: coat === 'ginger' ? (low ? [0.6, 0.57, 0.52] : mix([0.5, 0.25, 0.085], [0.33, 0.125, 0.03], stripe)) : low ? [0.55, 0.54, 0.52] : mix([0.2, 0.185, 0.165], [0.09, 0.08, 0.072], stripe) };
  });
}
function flowers(name) {
  const t = box.__flora.find((q) => q.k === name), G = new box.__Kit(9000 + name.length * 7 + name.charCodeAt(name.length - 1));
  t.fn(G);
  return read(new Model(), G.v, 11, G.i, (o) => ({ m: 'Matt', c: at(G.v, o + 6) }));
}
function join_(target, source, part, move = [0, 0, 0]) {
  source.place({ move });
  for (const list of source.parts.values()) for (const [m, corners] of list) for (let i = 0; i < corners.length; i += 3) target.tri(part, m, corners[i], corners[i + 1], corners[i + 2]);
}

// ---------- the list ----------
const PAINTS = { silver: [0.4, 0.4, 0.41], white: [0.6, 0.6, 0.58], red: [0.33, 0.018, 0.022], blue: [0.018, 0.045, 0.135], green: [0.02, 0.085, 0.06], sand: [0.42, 0.36, 0.27], sky: [0.115, 0.21, 0.3], yellow: [0.5, 0.3, 0.03] };
const list = [];
const add = (folder, name, says, make, options = {}) => list.push({ folder, name, says, make, ...options });
let props;
const prop = (key) => (props ??= run('__street()'))[key];
const thing = (folder, name, key, says, options) => add(folder, name, says, () => street(prop(key), options));

add('vehicles', 'race-car', 'Open-wheel race car', raceCar, { simplify: 0.35 });
add('vehicles', 'steam-train', 'Steam engine, tender and box car', train, { simplify: 0.4 });
add('vehicles', 'airliner', 'Two-deck airliner, 60 m long; the fans are a part of their own', airliner, { simplify: 0.4 });
thing('vehicles', 'car-sedan', 'sedan', 'Saloon car', { paint: PAINTS.silver });
thing('vehicles', 'car-hatchback', 'hatch', 'Small car', { paint: PAINTS.red });
thing('vehicles', 'car-suv', 'suv', 'Tall car', { paint: PAINTS.green });
thing('vehicles', 'car-estate', 'estate', 'Estate car', { paint: PAINTS.blue });
thing('vehicles', 'car-van', 'van', 'Van', { paint: PAINTS.white });
thing('vehicles', 'car-sport', 'sport', 'Sports car', { paint: PAINTS.red });
thing('vehicles', 'taxi', 'taxi', 'Yellow taxi with a roof lamp', { paint: PAINTS.yellow });
thing('vehicles', 'bus', 'bus', 'City bus', {});
thing('vehicles', 'scooter', 'scooter', 'Motor scooter', { paint: PAINTS.sky });
thing('vehicles', 'bicycle', 'bike', 'Bicycle', { paint: PAINTS.green });
for (const [name, key, says] of [['ocean-liner', 'liner', 'Cruise ship, 352 m long'], ['container-ship', 'boxship', 'Container ship, 400 m long'], ['tanker', 'tanker', 'Old tanker, 332 m long'], ['tugboat', 'tugboat', 'Harbour tug'], ['sailing-yacht', 'yacht', 'Sailing yacht'], ['fishing-boat', 'trawler', 'Fishing boat']]) add('ships', name, says, () => ship(key));
add('farm', 'cottage', 'Stone cottage with a tiled roof', () => farmModel(farm('cottage', 7400)).place({ move: [4.9, 0, 9.6] }).place({ turn: Math.PI / 2 - 2.16 }));
add('farm', 'windmill', 'Windmill; the sails are a part of their own and turn about their middle', windmill);
add('farm', 'fence', 'Split-rail fence along a bend, 13 m', () => farmModel(farm('fences', 7400, [[-1.9, -4.9, -17]])).ground(false));
add('farm', 'washing-line', 'Washing on a line', () => farmModel(farm('washing', 7400)).ground(false));
add('farm', 'hen', 'Hen', () => { const v = farm('hens', 7400); return farmModel(v.slice(0, v.length / 5)).ground(); });
add('farm', 'hen-brown', 'Brown hen', () => { const v = farm('hens', 7400); return farmModel(v.slice(v.length / 5, (2 * v.length) / 5)).ground(); });
// The film builds these in one go; the largest heap is the basket, then come four bales and two milk cans.
for (const [i, name, says] of [[0, 'fruit-basket', 'Wicker basket with fruit'], [3, 'straw-bale', 'Round straw bale'], [5, 'milk-can', 'Milk can']]) add('farm', name, says, () => farmModel(heaps(farm('things', 7400), 10, 0.06)[i]).ground());
for (const [name, key, says] of [
  ['street-lamp', 'lamp', 'Street lamp with one arm'], ['street-lamp-grand', 'lampW', 'Cast iron lamp with three lanterns'], ['wall-lantern', 'wallLamp', 'Lantern for a wall'], ['floor-lantern', 'lant', 'Big lantern for the ground'],
  ['shop-front', 'shop', 'Shop front with a lit window'], ['shop-awning', 'awning', 'Striped awning'], ['cafe-table', 'cafe', 'Café table with chairs and a parasol'], ['kiosk', 'kiosk', 'Round kiosk'],
  ['market-stall-1', 'stall0', 'Market stall with fruit'], ['market-stall-2', 'stall1', 'Market stall with flowers'], ['market-stall-3', 'stall2', 'Market stall with bread'], ['market-stall-4', 'stall3', 'Market stall with lanterns'],
  ['goods-bakery', 'ware0', 'Table of a baker'], ['goods-oil', 'ware1', 'Barrels with bottles of oil and syrup'], ['goods-fruit', 'ware2', 'Crates of fruit'], ['goods-books', 'ware3', 'Cart of books'], ['goods-flowers', 'ware4', 'Buckets of flowers'], ['goods-lamps', 'ware5', 'Table with lit lamps'], ['goods-china', 'ware6', 'Dresser with plates and cups'], ['goods-hats', 'ware7', 'Coats, hats and a suitcase'],
  ['bench', 'bench', 'Bench'], ['litter-bin', 'bin', 'Litter bin'], ['bollard', 'bollard', 'Bollard with a light'], ['bus-stop', 'busstop', 'Bus stop with a bench'], ['traffic-light', 'signalR', 'Traffic light, red'], ['road-sign', 'signA', 'Road sign without words'], ['road-sign-2', 'signB', 'Road sign without words'], ['drain-grate', 'grate', 'Grate in the road'],
  ['arbour', 'arbor', 'Garden arbour'], ['glasshouse', 'ghouse', 'Small glasshouse'], ['fountain', 'fountain', 'Stone fountain, 12 m wide, without its water'], ['carousel', 'carousel', 'Carousel'], ['steps', 'steps', 'A metre of steps'], ['garden-wall', 'wall', 'A metre of garden wall'],
  ['pot', 'pot', 'Clay pot'], ['planter', 'planter', 'Planter'], ['tub', 'tub', 'Round tub'], ['crate', 'crate', 'Crate'], ['flower-bed-edge', 'bed', 'Rim of a flower bed'], ['barrow', 'barrow', 'Flower barrow'],
]) thing('city', name, key, says, {});
add('city', 'ferris-wheel', 'Ferris wheel, 27 m high; wheel and cabins are parts of their own', () => {
  const model = new Model(), rod = { v: [], I: [] };
  join_(model, street(prop('stand_')), 'Stand');
  join_(model, street(prop('wheel')), 'Wheel');
  box.__rod = rod;
  run('for(let i=0;i<16;i++)for(const z of[-.7,.7]){const a=i/8*PI,c=cos(a),s=sin(a),w=.04;__box.quad(__rod,[-s*w,c*w,z],[s*w,-c*w,z],[c*10.9+s*w,s*10.9-c*w,z],[c*10.9-s*w,s*10.9+c*w,z],[.4,.42,.46]);}0');
  join_(model, street(rod), 'Wheel');
  for (let i = 0; i < 16; i++) { const a = (i / 8) * Math.PI; join_(model, street(prop('cabin'), { cloth: Object.values(PAINTS)[i % 8] }), 'Cabins', [Math.cos(a) * 11, Math.sin(a) * 11 - 0.8, 0]); }
  return model.place({ move: [0, 15, 0] });
});
for (const [name, key, says] of [['plane-tree', 'plane', 'Broad street tree'], ['plane-tree-2', 'plane2', 'Broad street tree with other leaves'], ['stone-pine', 'pine', 'Umbrella pine'], ['orange-tree', 'citrus', 'Small orange tree'], ['cypress', 'cypress', 'Slim cypress'], ['palm', 'palm', 'Palm']]) add('nature', name, says, () => plant(once('groves', () => run('__trees()'))[key][0]));
for (const [name, key, says, bloom] of [['geraniums', 'gera', 'A metre of geraniums for a window box', [0.62, 0.03, 0.04]], ['bougainvillea', 'casc', 'Bougainvillea hanging over a rail', [0.55, 0.03, 0.26]], ['ivy', 'ivy', 'Hanging ivy, 1.4 m'], ['shrub', 'shrub', 'Flowering shrub for a pot', [0.7, 0.4, 0.45]], ['clipped-ball', 'topi', 'Clipped ball on a stem'], ['kentia-palm', 'kent', 'Potted palm without its pot'], ['flower-bed', 'flow', 'A square metre of flowers', [0.75, 0.3, 0.1]], ['flower-strip', 'strip', 'A metre of flowers for a planter', [0.6, 0.08, 0.3]]]) add('nature', name, says, () => plant(once('plants', () => run('CPLANT.models()'))[key][0], { bloom }));
add('nature', 'hedge', 'A metre of clipped hedge', () => {
  const model = plant(once('plants', () => run('CPLANT.models()')).hedg[0]);
  join_(model, street(prop('hedge')), 'Core');
  return model;
});
for (const [name, code, says] of [['fallen-trunk', 'log(1,{L:10.5,r0:.30,r1:.13,plate:1,stubs:13,mo:.42})', 'Fallen tree with its roots, 10.5 m'], ['fallen-trunk-thick', 'log(2,{L:8.2,r0:.36,r1:.22,plate:1,stubs:7,mo:.62})', 'Fallen tree with its roots, 8 m'], ['log', 'log(3,{L:5.6,r0:.40,r1:.31,stubs:5,mo:.66})', 'Mossy log, 5.6 m'], ['branch', 'log(4,{L:4.6,r0:.085,r1:.04,stubs:6,mo:.45,seg:8})', 'Fallen branch'], ['stump', 'stump(5,{r:.36,H_:.46,h:.34,mo:.62})', 'Mossy stump'], ['stump-tall', 'stump(6,{r:.30,H_:1.15,h:.75,mo:.45})', 'Tall torn stump'], ['boulder-1', 'stone(7,[1,.62,.78])', 'Mossy boulder'], ['boulder-2', 'stone(8,[.8,.75,.95])', 'Mossy boulder'], ['boulder-3', 'stone(9,[1.1,.48,.9])', 'Flat mossy boulder']]) add('nature', name, says, () => wild(run(`__dead.${code}`)));
const MEADOW = { hay: 'Tall dry grass', parsley: 'Cow parsley', thistle: 'Thistles', poppytall: 'Poppies in tall grass', cosmos: 'Cosmos', rush: 'Rushes', grass: 'Grass', soft: 'Fine grass', lush: 'Broad grass', mown: 'Short grass', daisy: 'Daisies', butter: 'Buttercups', poppy: 'Poppies', corn: 'Cornflowers', clover: 'White clover', redclover: 'Red clover', knap: 'Knapweed', sorrel: 'Sorrel', plantain: 'Plantain', clocks: 'Dandelion clocks', dock: 'Dock leaves', fern: 'Fern', mix: 'Mixed flowers', bare: 'Thin grass' };
// 'far' ones are long strips for the distance, with up to 145,000 triangles.
for (const { k } of box.__flora) if (!k.startsWith('far')) add('nature/meadow', k, MEADOW[k.replace(/\d$/, '')], () => flowers(k));
for (const [name, says] of [['gull', 'Gull, gliding; head and wings are parts'], ['gannet', 'Gannet, gliding; head and wings are parts'], ['puffin', 'Puffin, gliding; head and wings are parts']]) add('animals', name, says, () => bird(name));
add('animals', 'cat-sitting', 'Ginger street cat, sitting', () => cat('sit', 'ginger'), { simplify: 0.5 });
add('animals', 'cat-walking', 'Tabby street cat, walking', () => cat('walk', 'tabby'), { simplify: 0.5 });

// ---------- a sheet with a small view of every model ----------
function view(model, S) {
  const { lo, hi } = model.bounds(), mid = lo.map((x, i) => (x + hi[i]) / 2), turn = 0.65, tilt = 0.32, c = Math.cos(turn), s = Math.sin(turn), ct = Math.cos(tilt), st = Math.sin(tilt), sun = unit([0.35, 0.8, 0.5]);
  const eye = (p) => { const x = p[0] - mid[0], y = p[1] - mid[1], z = p[2] - mid[2], a = c * x - s * z, b = s * x + c * z; return [a, y * ct - b * st, y * st + b * ct]; };
  let w = 1e-6;
  for (let i = 0; i < 8; i++) { const q = eye([i & 1 ? lo[0] : hi[0], i & 2 ? lo[1] : hi[1], i & 4 ? lo[2] : hi[2]]); w = Math.max(w, Math.abs(q[0]), Math.abs(q[1])); }
  const N = S * 2, k = (N * 0.46) / w, depth = new Float32Array(N * N).fill(-1e9), rgb = new Float32Array(N * N * 3).fill(0.72);
  for (const [part, group] of model.parts) for (const [key, corners] of group) {
    const [kind, rest] = key.split(':'), d = KINDS[kind], image = kind === 'Front' || kind === 'Back' ? facePicture(kind === 'Front' ? 1 : -1, rest.split(' ').map(Number)) : d.picture?.(), lit = kind === 'Glow' ? rest.split(' ').map(Number) : null, off = model.pivots?.[part] ?? [0, 0, 0];
    for (let i = 0; i < corners.length; i += 3) {
      const V = [corners[i], corners[i + 1], corners[i + 2]], P = V.map((v) => { const q = eye(v.p.map((x, j) => x + off[j])); return [q[0] * k + N / 2, N / 2 - q[1] * k, q[2]]; });
      const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0]))), y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
      const light = V.map((v) => { const n = unit(v.n), back = area > 0 && !d.cut ? -1 : 1; return 0.42 + 0.14 * n[1] * back + 0.75 * Math.max(0, dot(n, sun) * back); });
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, b = ((px - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (py - P[0][1])) / area, g = ((P[1][0] - P[0][0]) * (py - P[0][1]) - (px - P[0][0]) * (P[1][1] - P[0][1])) / area, a = 1 - b - g;
        if (a < 0 || b < 0 || g < 0) continue;
        const z = a * P[0][2] + b * P[1][2] + g * P[2][2], o = y * N + x;
        if (z <= depth[o]) continue;
        let tint = WHITE;
        if (image) {
          const u = a * V[0].t[0] + b * V[1].t[0] + g * V[2].t[0], t = a * V[0].t[1] + b * V[1].t[1] + g * V[2].t[1], q = (Math.min(image.h - 1, Math.floor((t - Math.floor(t)) * image.h)) * image.w + Math.min(image.w - 1, Math.floor((u - Math.floor(u)) * image.w))) * 4;
          if (d.cut && image.data[q + 3] < 102) continue;
          tint = [0, 1, 2].map((j) => (image.data[q + j] / 255) ** 2.2);
        }
        depth[o] = z;
        const l = a * light[0] + b * light[1] + g * light[2];
        for (let j = 0; j < 3; j++) rgb[o * 3 + j] = lit ? lit[j] : (a * V[0].c[j] + b * V[1].c[j] + g * V[2].c[j]) * tint[j] * l * 1.35;
      }
    }
  }
  return (x, y) => [0, 1, 2].map((j) => (rgb[(y * 2 * N + x * 2) * 3 + j] + rgb[(y * 2 * N + x * 2 + 1) * 3 + j] + rgb[((y * 2 + 1) * N + x * 2) * 3 + j] + rgb[((y * 2 + 1) * N + x * 2 + 1) * 3 + j]) / 4);
}

// ---------- go ----------
await MeshoptSimplifier.ready;
const S = 200, folders = new Map(), rows = [];
for (const item of list) {
  if (only && !`${item.folder}/${item.name}`.includes(only)) continue;
  box.__meshes.length = 0;
  const model = item.make();
  if (!model?.parts.size) { console.log(`nothing: ${item.name}`); continue; }
  const { bytes, triangles } = glb(item.name, model, item.simplify), { lo, hi } = model.bounds(), folder = join(OUT, item.folder);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${item.name}.glb`), bytes);
  const group = item.folder.replace('/', '-');
  if (!folders.has(group)) folders.set(group, []);
  folders.get(group).push(view(model, S));
  rows.push({ file: `${item.folder}/${item.name}.glb`, what: item.says, metres: hi.map((x, i) => +(x - lo[i]).toFixed(2)), triangles, kB: Math.round(bytes.length / 1024), parts: [...model.parts.keys()] });
  console.log(`${item.folder}/${item.name}: ${triangles} triangles, ${(bytes.length / 1024).toFixed(0)} kB, ${hi.map((x, i) => (x - lo[i]).toFixed(1)).join(' x ')} m`);
}
for (const [group, cells] of folders) {
  const across = Math.min(6, cells.length), h = Math.ceil(cells.length / across), grey = [0.72, 0.72, 0.72];
  writeFileSync(join(OUT, only && !group.startsWith(only) ? 'preview-part.png' : `preview-${group}.png`), picture(across * S, h * S, (_, __, x, y) => cells[Math.floor(y / S) * across + Math.floor(x / S)]?.(x % S, y % S) ?? grey).file);
}
if (!only) writeFileSync(join(OUT, 'models.json'), `[\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n]\n`);
console.log(`${rows.length} models, ${(rows.reduce((s, r) => s + r.kB, 0) / 1024).toFixed(1)} MB`);
