// Models the animals, the people and the visitor's own hand out of soft shapes, gives them skeletons and movements, and writes standard .glb files.
// Run: node tools/make-characters.mjs [name ...]
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  AnimationClip, Bone, BufferAttribute, BufferGeometry, Color, Euler, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, Scene, Skeleton, SkinnedMesh,
  SphereGeometry, Matrix4, Uint16BufferAttribute, Vector3, VectorKeyframeTrack,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// The exporter expects this part of a browser.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
};

/* ---------- soft shapes ---------- */
const V = (x, y, z) => new Vector3(x, y, z);
/** Distance to a limb that is `r1` thick at `a` and `r2` at `b`. */
function limb(a, b, r1, r2) {
  const along = b.clone().sub(a), long2 = along.lengthSq();
  return (p) => {
    const x = p.x - a.x, y = p.y - a.y, z = p.z - a.z;
    const t = Math.max(0, Math.min(1, (x * along.x + y * along.y + z * along.z) / long2));
    return Math.hypot(x - along.x * t, y - along.y * t, z - along.z * t) - (r1 + (r2 - r1) * t);
  };
}
/** An egg with three radii, turned by `turn` (degrees about x, y, z). */
function egg(c, r, turn = [0, 0, 0]) {
  const back = new Matrix4().makeRotationFromEuler(new Euler(...turn.map((d) => (d * Math.PI) / 180))).invert();
  const q = V(0, 0, 0), least = Math.min(r[0], r[1], r[2]);
  return (p) => {
    q.copy(p).sub(c).applyMatrix4(back);
    const k0 = Math.hypot(q.x / r[0], q.y / r[1], q.z / r[2]);
    const k1 = Math.hypot(q.x / r[0] ** 2, q.y / r[1] ** 2, q.z / r[2] ** 2);
    return k1 < 1e-6 ? -least : (k0 * (k0 - 1)) / k1;
  };
}
/** A round coat or skirt that widens downward, `thick` metres thick at its hem. Rows are [height, radius across, radius front to back]. */
function gown(rows, x = 0, z = 0) {
  return (p) => {
    const top = rows[0][0], low = rows.at(-1)[0], y = Math.max(low, Math.min(top, p.y));
    let i = 0;
    while (i < rows.length - 2 && y < rows[i + 1][0]) i++;
    const t = (rows[i][0] - y) / (rows[i][0] - rows[i + 1][0]), rx = rows[i][1] + (rows[i + 1][1] - rows[i][1]) * t, rz = rows[i][2] + (rows[i + 1][2] - rows[i][2]) * t;
    const k = Math.hypot((p.x - x) / rx, (p.z - z) / rz), side = (k - 1) * Math.min(rx, rz), up = Math.max(p.y - top, low - p.y);
    return Math.min(Math.max(side, up), 0) + Math.hypot(Math.max(side, 0), Math.max(up, 0)) - 0.008;
  };
}
/** Where two shapes meet they flow together over `k` metres. */
const blend = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/**
 * A creature: `bones` are name: [parent, x, y, z]. `parts` are { bone, shape, color, soft }; `soft` is how far it flows into what came before it.
 * `weigh(p)` gives a part its own share of bones. `extras` are small hard pieces such as eyes: { bone, at, size, color, turn }.
 */
function build({ name, bones, parts, extras = [], cell, clips, dye, height }) {
  /* the surface, by the method of surface nets */
  const low = V(Infinity, Infinity, Infinity), high = V(-Infinity, -Infinity, -Infinity);
  const probe = V(0, 0, 0);
  const all = (p) => { let d = 9; for (const part of parts) d = blend(d, part.shape(p), part.soft ?? 0.03); return d; };
  const [w, h, l] = height.box;
  low.set(-w, -0.05, l[0]); high.set(w, h, l[1]);
  const nx = Math.ceil((high.x - low.x) / cell) + 1, ny = Math.ceil((high.y - low.y) / cell) + 1, nz = Math.ceil((high.z - low.z) / cell) + 1;
  const field = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = all(probe.set(low.x + i * cell, low.y + j * cell, low.z + k * cell));
  const own = new Int32Array(nx * ny * nz).fill(-1), points = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
    const inside = d.filter((v) => v < 0).length;
    if (inside === 0 || inside === 8) continue;
    const sum = V(0, 0, 0);
    let n = 0;
    for (const [a, b] of EDGES) {
      if (d[a] < 0 === d[b] < 0) continue;
      const t = d[a] / (d[a] - d[b]);
      sum.x += (a & 1) + ((b & 1) - (a & 1)) * t; sum.y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sum.z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      n++;
    }
    own[at(i, j, k)] = points.length;
    points.push(V(low.x + (i + sum.x / n) * cell, low.y + (j + sum.y / n) * cell, low.z + (k + sum.z / n) * cell));
  }
  const index = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) quad(own[at(i, j - 1, k - 1)], own[at(i, j, k - 1)], own[at(i, j, k)], own[at(i, j - 1, k)], !here);
    if (here !== field[at(i, j + 1, k)] < 0) quad(own[at(i - 1, j, k - 1)], own[at(i - 1, j, k)], own[at(i, j, k)], own[at(i, j, k - 1)], !here);
    if (here !== field[at(i, j, k + 1)] < 0) quad(own[at(i - 1, j - 1, k)], own[at(i, j - 1, k)], own[at(i, j, k)], own[at(i - 1, j, k)], !here);
  }

  /* direction, paint and weights of every point */
  const names = Object.keys(bones), position = [], normal = [], color = [], joints = [], weights = [];
  const hold = (share) => {
    const top = Object.entries(share).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0);
    for (let i = 0; i < 4; i++) { joints.push(top[i] ? names.indexOf(top[i][0]) : 0); weights.push(top[i] ? top[i][1] / sum : 0); }
  };
  const e = cell * 0.4, q = V(0, 0, 0), paint = new Color();
  for (const p of points) {
    // Onto the true surface, so that the net does not show.
    const gradient = () => V(all(q.set(p.x + e, p.y, p.z)) - all(q.set(p.x - e, p.y, p.z)), all(q.set(p.x, p.y + e, p.z)) - all(q.set(p.x, p.y - e, p.z)), all(q.set(p.x, p.y, p.z + e)) - all(q.set(p.x, p.y, p.z - e)));
    let up = gradient(); up.normalize();
    p.addScaledVector(up, -Math.max(-cell, Math.min(cell, all(p))) * 0.9);
    up = gradient().normalize();
    position.push(p.x, p.y, p.z); normal.push(up.x, up.y, up.z);
    const near = parts.map((part) => part.shape(p)), least = Math.min(...near);
    const share = {};
    let r = 0, g = 0, b = 0, total = 0;
    parts.forEach((part, i) => {
      const off = near[i] - least, hue = Math.exp(-off / (cell * 0.35));
      if (hue > 0.001) { paint.set(part.color); r += paint.r * hue; g += paint.g * hue; b += paint.b * hue; total += hue; }
      const pull = Math.exp(-off / 0.022);
      if (pull < 0.002) return;
      for (const [bone, much] of Object.entries(part.weigh ? part.weigh(p) : { [part.bone]: 1 })) share[bone] = (share[bone] ?? 0) + pull * much;
    });
    paint.setRGB(r / total, g / total, b / total);
    dye?.(p, up, paint);
    color.push(paint.r, paint.g, paint.b);
    hold(share);
  }
  for (const { bone, at: spot, size, color: hue, turn = [0, 0, 0], wide = 12, proud } of extras) {
    // `proud`: laid on the surface in front of it, standing out by so much.
    if (proud !== undefined) { q.set(spot.x, spot.y, 0.3); while (q.z > 0 && all(q) > 0) q.z -= 0.0005; spot.z = q.z + proud; }
    const ball = new SphereGeometry(1, wide, Math.ceil(wide * 0.7)), place = new Matrix4().makeRotationFromEuler(new Euler(...turn.map((d) => (d * Math.PI) / 180)));
    place.multiply(new Matrix4().makeScale(...size)).setPosition(spot);
    ball.applyMatrix4(place);
    const first = position.length / 3, from = ball.getAttribute('position'), way = ball.getAttribute('normal');
    paint.set(hue);
    for (let i = 0; i < from.count; i++) {
      position.push(from.getX(i), from.getY(i), from.getZ(i)); normal.push(way.getX(i), way.getY(i), way.getZ(i)); color.push(paint.r, paint.g, paint.b);
      hold({ [bone]: 1 });
    }
    for (let i = 0; i < ball.index.count; i++) index.push(first + ball.index.getX(i));
  }

  /* skeleton */
  const made = {};
  for (const [bone, [parent, x, y, z]] of Object.entries(bones)) {
    const b = (made[bone] = new Bone());
    b.name = bone;
    const from = parent ? bones[parent] : [null, 0, 0, 0];
    b.position.set(x - from[1], y - from[2], z - from[3]);
    if (parent) made[parent].add(b);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  shape.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4));
  shape.setAttribute('skinWeight', new BufferAttribute(new Float32Array(weights), 4));
  shape.setIndex(index);
  const body = new SkinnedMesh(shape, new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, name: 'Paint' }));
  body.name = name;
  const root = made[names[0]];
  body.add(root);
  body.updateMatrixWorld(true);
  body.bind(new Skeleton(names.map((n) => made[n])));

  /* movements: move(t) with t from 0 to 1 gives { bone: [x, y, z in degrees], lift: [x, y, z in metres] } */
  const turn = new Quaternion();
  const animations = Object.entries(clips).map(([clip, { seconds, move, keys = Math.max(12, Math.round(seconds * 14)) }]) => {
    const times = Array.from({ length: keys + 1 }, (_, i) => (i / keys) * seconds), frames = times.map((s) => move(s / seconds)), tracks = [];
    for (const bone of names) {
      const values = [];
      let still = true;
      for (const frame of frames) {
        const [x, y, z] = frame[bone] ?? [0, 0, 0];
        if (x || y || z) still = false;
        turn.setFromEuler(new Euler((x * Math.PI) / 180, (y * Math.PI) / 180, (z * Math.PI) / 180, 'YXZ'));
        values.push(turn.x, turn.y, turn.z, turn.w);
      }
      // Bones at rest need two keys, so that one movement leaves nothing behind for the next.
      if (still) tracks.push(new QuaternionKeyframeTrack(`${bone}.quaternion`, [0, seconds], [0, 0, 0, 1, 0, 0, 0, 1]));
      else tracks.push(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
    }
    const rest = made[names[0]].position;
    tracks.push(new VectorKeyframeTrack(`${names[0]}.position`, times, frames.flatMap((f) => [rest.x + (f.lift?.[0] ?? 0), rest.y + (f.lift?.[1] ?? 0), rest.z + (f.lift?.[2] ?? 0)])));
    return new AnimationClip(clip, seconds, tracks);
  });
  const scene = new Scene();
  scene.name = name;
  scene.add(body);
  return { scene, animations, triangles: index.length / 3, points: position.length / 3 };
}

const sin = (t, late = 0) => Math.sin((t + late) * Math.PI * 2);
const bump = (t, from, to) => { const x = (t - from) / (to - from); return x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI) ** 2; };
/** 0 before `a`, 1 between `b` and `c`, 0 again after `d`. */
const hold = (t, a, b, c, d) => { const s = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); }; return s((t - a) / (b - a)) * (1 - s((t - c) / (d - c))); };
const both = (make) => [1, -1].flatMap(make);

const makers = {};

/* ---------- the deer ---------- */
makers.deer = () => {
  const coat = '#B9793F', dark = '#8A552B', cream = '#F3E3C6', horn = '#D9C7A2', hoof = '#4A372C';
  const bones = {
    body: [null, 0, 0.92, -0.05], chest: ['body', 0, 0.94, 0.3], neck: ['chest', 0, 1.02, 0.43], throat: ['neck', 0, 1.24, 0.56], head: ['throat', 0, 1.43, 0.63],
    earL: ['head', 0.055, 1.53, 0.6], earR: ['head', -0.055, 1.53, 0.6], tail: ['body', 0, 1.0, -0.5],
  };
  for (const [s, side] of [['L', 1], ['R', -1]]) {
    bones[`fore${s}`] = ['chest', 0.095 * side, 0.82, 0.3]; bones[`foreShin${s}`] = [`fore${s}`, 0.095 * side, 0.45, 0.31]; bones[`foreFoot${s}`] = [`foreShin${s}`, 0.095 * side, 0.12, 0.3];
    bones[`hind${s}`] = ['body', 0.1 * side, 0.86, -0.36]; bones[`hindShin${s}`] = [`hind${s}`, 0.1 * side, 0.52, -0.3]; bones[`hindFoot${s}`] = [`hindShin${s}`, 0.1 * side, 0.36, -0.46];
  }
  const parts = [
    { bone: 'body', shape: egg(V(0, 0.93, -0.18), [0.165, 0.19, 0.36], [3, 0, 0]), color: coat, soft: 0.1 },
    { bone: 'chest', shape: egg(V(0, 0.92, 0.24), [0.15, 0.2, 0.24], [-10, 0, 0]), color: coat, soft: 0.12 },
    { bone: 'body', shape: egg(V(0, 0.9, -0.38), [0.155, 0.19, 0.17]), color: coat, soft: 0.1 },
    { bone: 'neck', shape: limb(V(0, 0.98, 0.36), V(0, 1.22, 0.53), 0.115, 0.075), color: coat, soft: 0.09 },
    { bone: 'throat', shape: limb(V(0, 1.22, 0.53), V(0, 1.42, 0.61), 0.075, 0.062), color: coat, soft: 0.05 },
    { bone: 'head', shape: egg(V(0, 1.465, 0.655), [0.074, 0.078, 0.1], [12, 0, 0]), color: coat, soft: 0.05 },
    { bone: 'head', shape: limb(V(0, 1.44, 0.72), V(0, 1.405, 0.84), 0.052, 0.034), color: coat, soft: 0.045 },
    { bone: 'tail', shape: limb(V(0, 1.02, -0.5), V(0, 0.9, -0.6), 0.036, 0.024), color: dark, soft: 0.03 },
    ...both((side) => {
      const s = side > 0 ? 'L' : 'R', x = 0.095 * side, y = 0.1 * side;
      return [
        { bone: `fore${s}`, shape: limb(V(x * 0.95, 0.86, 0.27), V(x, 0.46, 0.31), 0.074, 0.036), color: coat, soft: 0.05 },
        { bone: `foreShin${s}`, shape: limb(V(x, 0.46, 0.31), V(x, 0.13, 0.3), 0.036, 0.024), color: coat, soft: 0.02 },
        { bone: `foreFoot${s}`, shape: limb(V(x, 0.12, 0.3), V(x, 0.035, 0.325), 0.026, 0.034), color: hoof, soft: 0.015 },
        { bone: `hind${s}`, shape: limb(V(y * 0.9, 0.86, -0.36), V(y, 0.54, -0.3), 0.115, 0.05), color: coat, soft: 0.06 },
        { bone: `hindShin${s}`, shape: limb(V(y, 0.53, -0.3), V(y, 0.36, -0.46), 0.048, 0.031), color: coat, soft: 0.025 },
        { bone: `hindFoot${s}`, shape: limb(V(y, 0.36, -0.46), V(y, 0.1, -0.41), 0.031, 0.024), color: coat, soft: 0.02 },
        { bone: `hindFoot${s}`, shape: limb(V(y, 0.1, -0.41), V(y, 0.035, -0.385), 0.026, 0.034), color: hoof, soft: 0.015 },
        { bone: `ear${s}`, shape: egg(V(0.115 * side, 1.565, 0.585), [0.078, 0.036, 0.017], [0, 18 * side, 28 * side]), color: coat, soft: 0.012 },
        // Small antlers: a beam that curves up, with two points.
        { bone: 'head', shape: limb(V(0.03 * side, 1.53, 0.63), V(0.075 * side, 1.65, 0.575), 0.015, 0.0125), color: horn, soft: 0.01 },
        { bone: 'head', shape: limb(V(0.075 * side, 1.65, 0.575), V(0.118 * side, 1.77, 0.6), 0.0125, 0.008), color: horn, soft: 0.008 },
        { bone: 'head', shape: limb(V(0.07 * side, 1.64, 0.58), V(0.072 * side, 1.715, 0.66), 0.011, 0.0065), color: horn, soft: 0.008 },
        { bone: 'head', shape: limb(V(0.1 * side, 1.715, 0.587), V(0.165 * side, 1.77, 0.555), 0.0095, 0.006), color: horn, soft: 0.008 },
      ];
    }),
  ];
  const pale = new Color(cream), deep = new Color(dark), nose = new Color('#2C2220'), pink = new Color('#E8B99A');
  const spots = [];
  for (let i = 0; i < 46; i++) { const t = (i * 0.618) % 1, row = i % 3; spots.push([-0.5 + t * 0.78, 1.075 - row * 0.062 - 0.02 * Math.sin(i * 7), 0.015 + 0.006 * Math.sin(i * 3)]); }
  const dye = (p, up, c) => {
    const onBody = p.y > 0.6 && p.y < 1.14 && p.z < 0.36 && p.z > -0.56, leg = Math.abs(p.x) > 0.04 && p.y < 0.75;
    // Belly, throat, muzzle, rump and the inside of the ears are pale; the back is darker.
    let light = onBody && !leg ? smooth(-0.35, -0.75, up.y) : 0;
    light = Math.max(light, p.z > 0.45 && p.y > 1.02 && p.y < 1.4 ? smooth(0.35, 0.75, up.z) * 0.95 : 0);
    light = Math.max(light, p.z > 0.74 && p.y > 1.3 ? smooth(1.425, 1.4, p.y) : 0);
    light = Math.max(light, p.z < -0.5 && p.y > 0.72 && p.y < 1.0 ? smooth(-0.3, -0.7, up.z) : 0);
    light = Math.max(light, leg && p.y < 0.7 && p.y > 0.1 ? smooth(0.2, 0.8, -Math.sign(p.x) * up.x) * 0.7 : 0);
    if (onBody && up.y > 0) c.lerp(deep, smooth(0.86, 0.99, up.y) * 0.55);
    c.lerp(pale, light);
    if (onBody && Math.abs(up.x) > 0.15) for (const [z, y, r] of spots) c.lerp(pale, smooth(r, r * 0.55, Math.hypot(p.z - z, p.y - y)) * 0.95);
    if (p.y > 1.52 && p.y < 1.63 && Math.abs(p.x) > 0.075) c.lerp(pink, smooth(0.2, 0.6, up.z) * 0.8);
    if (p.z > 0.852) c.lerp(nose, smooth(0.852, 0.862, p.z) * smooth(1.385, 1.4, p.y));
  };
  const extras = both((side) => [
    { bone: 'head', at: V(0.066 * side, 1.478, 0.712), size: [0.014, 0.022, 0.02], turn: [0, 26 * side, 0], color: '#1C1412' },
    { bone: 'head', at: V(0.0785 * side, 1.4865, 0.721), size: [0.0035, 0.006, 0.0055], color: '#FFFFFF', wide: 8 },
  ]);
  const legs = (t, swing, bend, order) => {
    const out = {};
    for (const [s, late] of [['L', 0], ['R', order.across]]) {
      const f = t + late, h = t + late + order.behind;
      out[`fore${s}`] = [-swing * sin(f), 0, 0]; out[`foreShin${s}`] = [bend * Math.max(0, sin(f, 0.22)) ** 1.3, 0, 0]; out[`foreFoot${s}`] = [bend * 0.5 * Math.max(0, sin(f, 0.14)), 0, 0];
      out[`hind${s}`] = [-swing * 0.9 * sin(h), 0, 0]; out[`hindShin${s}`] = [bend * 0.55 * Math.max(0, sin(h, 0.22)), 0, 0]; out[`hindFoot${s}`] = [-bend * 0.45 * Math.max(0, sin(h, 0.2)), 0, 0];
    }
    return out;
  };
  const ears = (t) => ({ earL: [0, 34 * bump(t, 0.2, 0.28) + 20 * bump(t, 0.62, 0.68), 0], earR: [0, -30 * bump(t, 0.42, 0.5), 0], tail: [18 * bump(t, 0.3, 0.36) + 18 * bump(t, 0.36, 0.42), 0, 22 * bump(t, 0.7, 0.82)] });
  return {
    name: 'Deer', bones, parts, extras, dye, cell: 0.0135, height: { box: [0.24, 1.86, [-0.7, 0.96]] },
    clips: {
      Idle: { seconds: 6, move: (t) => ({ chest: [0.8 * sin(t * 2), 0, 0], neck: [1.5 * sin(t), 0, 0], throat: [0, 20 * hold(t, 0.1, 0.2, 0.42, 0.52) - 24 * hold(t, 0.58, 0.68, 0.88, 0.97), 0], head: [2 * sin(t, 0.2), 8 * hold(t, 0.1, 0.2, 0.42, 0.52) - 8 * hold(t, 0.58, 0.68, 0.88, 0.97), 0], ...ears(t) }) },
      Graze: {
        seconds: 7,
        move: (t) => {
          const down = hold(t, 0.02, 0.16, 0.82, 0.97), chew = sin(t * 14) * down;
          return { neck: [66 * down, 6 * sin(t * 2) * down, 0], throat: [38 * down + 2 * chew, 0, 0], head: [-14 * down + 4 * chew, 0, 0], chest: [9 * down, 0, 0], foreL: [-9 * down - 9 * down, 0, 0], foreR: [-9 * down + 9 * down, 0, 0], ...ears(t) };
        },
      },
      Walk: { seconds: 1.25, keys: 24, move: (t) => ({ ...legs(t, 23, 46, { across: 0.5, behind: 0.25 }), lift: [0, 0.012 * sin(t * 2), 0], body: [0, 0, 1.6 * sin(t)], neck: [3.5 * sin(t * 2, 0.1), 0, 0], head: [-3 * sin(t * 2, 0.1), 0, 0], tail: [6 * sin(t * 2), 0, 0] }) },
      Run: { seconds: 0.52, keys: 20, move: (t) => ({ ...legs(t, 46, 82, { across: 0.1, behind: 0.45 }), lift: [0, 0.1 * sin(t, 0.1), 0], body: [9 * sin(t, 0.3), 0, 0], chest: [-7 * sin(t, 0.3), 0, 0], neck: [12 + 7 * sin(t), 0, 0], head: [-8, 0, 0], tail: [-48, 0, 0], earL: [0, -30, 0], earR: [0, 30, 0] }) },
    },
  };
};

function smooth(a, b, v) { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }

/* ---------- the rabbit ---------- */
makers.rabbit = () => {
  const fur = '#A88B6C', cream = '#F4EBDD', dark = '#7C6148';
  const bones = {
    body: [null, 0, 0.13, -0.08], chest: ['body', 0, 0.15, 0.04], head: ['chest', 0, 0.235, 0.1], earL: ['head', 0.022, 0.3, 0.085], earR: ['head', -0.022, 0.3, 0.085],
    earTipL: ['earL', 0.032, 0.375, 0.06], earTipR: ['earR', -0.032, 0.375, 0.06], tail: ['body', 0, 0.12, -0.185],
    foreL: ['chest', 0.035, 0.11, 0.075], foreR: ['chest', -0.035, 0.11, 0.075], hindL: ['body', 0.055, 0.1, -0.1], hindR: ['body', -0.055, 0.1, -0.1], footL: ['hindL', 0.062, 0.03, -0.13], footR: ['hindR', -0.062, 0.03, -0.13],
  };
  const parts = [
    { bone: 'body', shape: egg(V(0, 0.125, -0.085), [0.08, 0.098, 0.115]), color: fur, soft: 0.05 },
    { bone: 'chest', shape: egg(V(0, 0.14, 0.03), [0.062, 0.082, 0.078], [-30, 0, 0]), color: fur, soft: 0.06 },
    { bone: 'head', shape: egg(V(0, 0.245, 0.115), [0.053, 0.053, 0.064], [10, 0, 0]), color: fur, soft: 0.03 },
    { bone: 'head', shape: egg(V(0, 0.228, 0.16), [0.032, 0.027, 0.027]), color: cream, soft: 0.022 },
    { bone: 'tail', shape: egg(V(0, 0.125, -0.198), [0.033, 0.034, 0.031]), color: cream, soft: 0.012 },
    ...both((side) => {
      const s = side > 0 ? 'L' : 'R';
      return [
        { bone: `ear${s}`, shape: egg(V(0.027 * side, 0.335, 0.075), [0.0195, 0.055, 0.0105], [-14, 0, -8 * side]), color: fur, soft: 0.012 },
        { bone: `earTip${s}`, shape: egg(V(0.036 * side, 0.405, 0.054), [0.017, 0.046, 0.009], [-18, 0, -8 * side]), color: fur, soft: 0.014 },
        { bone: `fore${s}`, shape: limb(V(0.034 * side, 0.11, 0.07), V(0.034 * side, 0.02, 0.095), 0.026, 0.017), color: fur, soft: 0.02 },
        { bone: `fore${s}`, shape: egg(V(0.034 * side, 0.015, 0.108), [0.017, 0.014, 0.026]), color: cream, soft: 0.012 },
        { bone: `hind${s}`, shape: egg(V(0.06 * side, 0.085, -0.09), [0.036, 0.062, 0.07], [-18, 0, 0]), color: fur, soft: 0.022 },
        { bone: `foot${s}`, shape: egg(V(0.063 * side, 0.017, -0.065), [0.02, 0.016, 0.066]), color: cream, soft: 0.016 },
      ];
    }),
  ];
  const pale = new Color(cream), deep = new Color(dark), pink = new Color('#E9AFA0');
  const dye = (p, up, c) => {
    if (p.y < 0.2) c.lerp(pale, smooth(-0.2, -0.7, up.y) * 0.9);
    if (p.z > 0.04 && p.y < 0.24) c.lerp(pale, smooth(0.3, 0.8, up.z) * smooth(0.075, 0.12, p.y) * smooth(0.044, 0.026, Math.abs(p.x)) * 0.9);
    if (p.y > 0.05 && p.y < 0.3 && p.z < 0.06) c.lerp(deep, smooth(0.55, 0.95, up.y) * 0.5);
    if (p.y > 0.31 && Math.abs(p.x) > 0.012) c.lerp(pink, smooth(0.35, 0.75, up.z) * 0.85);
    if (p.y > 0.43) c.lerp(deep, smooth(0.43, 0.445, p.y) * 0.8);
  };
  const extras = [
    ...both((side) => [
      { bone: 'head', at: V(0.0455 * side, 0.254, 0.142), size: [0.0085, 0.0145, 0.013], turn: [0, 32 * side, 0], color: '#1D1413', wide: 10 },
      { bone: 'head', at: V(0.0535 * side, 0.26, 0.1475), size: [0.002, 0.0038, 0.0035], color: '#FFFFFF', wide: 6 },
    ]),
    { bone: 'head', at: V(0, 0.24, 0.186), size: [0.0075, 0.0055, 0.005], color: '#D98B84', wide: 8 },
  ];
  const ears = (t) => ({ earL: [6 * sin(t * 2), 0, -4 - 16 * bump(t, 0.3, 0.38)], earR: [6 * sin(t * 2, 0.1), 26 * bump(t, 0.55, 0.66), 4], earTipL: [10 * bump(t, 0.3, 0.42), 0, 0], earTipR: [10 * bump(t, 0.55, 0.7), 0, 0] });
  return {
    name: 'Rabbit', bones, parts, extras, dye, cell: 0.0052, height: { box: [0.12, 0.48, [-0.26, 0.23]] },
    clips: {
      Idle: { seconds: 5, keys: 90, move: (t) => ({ chest: [1.5 * sin(t * 4), 0, 0], head: [1.2 * sin(t * 26) * (1 - bump(t, 0.4, 0.6)), 18 * hold(t, 0.35, 0.42, 0.6, 0.68) - 16 * hold(t, 0.74, 0.8, 0.92, 0.98), 0], ...ears(t) }) },
      Graze: { seconds: 5, keys: 90, move: (t) => { const down = hold(t, 0.03, 0.14, 0.85, 0.96); return { chest: [26 * down, 0, 0], head: [34 * down + 5 * sin(t * 20) * down, 0, 0], foreL: [-26 * down, 0, 0], foreR: [-26 * down, 0, 0], ...ears(t) }; } },
      // One leap: it gathers, pushes off with both hind feet, stretches and lands on its hands.
      Walk: {
        seconds: 0.6, keys: 24,
        move: (t) => {
          const air = bump(t, 0.12, 0.78), push = bump(t, 0.02, 0.4), land = bump(t, 0.6, 1.0);
          return { lift: [0, 0.075 * air - 0.012 * bump(t, 0.82, 1.12), 0], body: [-15 * push + 13 * land, 0, 0], chest: [-6 * push + 5 * land, 0, 0], head: [12 * push - 9 * land, 0, 0], hindL: [62 * push - 26 * land, 0, 0], hindR: [62 * push - 26 * land, 0, 0], footL: [38 * push, 0, 0], footR: [38 * push, 0, 0], foreL: [-48 * push - 16 * land, 0, 0], foreR: [-42 * push - 10 * land, 0, 0], earL: [-26 * air, 0, 0], earR: [-26 * air, 0, 0], earTipL: [-20 * air, 0, 0], earTipR: [-20 * air, 0, 0], tail: [-15 * push, 0, 0] };
        },
      },
    },
  };
};

/* ---------- people ---------- */
/** The bones of a person `tall` metres high up to the crown. Arms hang half out, so that they stay clear of the body. */
function person() {
  const bones = {
    hips: [null, 0, 0.8, 0], spine: ['hips', 0, 0.92, 0], chest: ['spine', 0, 1.08, -0.005], neck: ['chest', 0, 1.24, -0.01], head: ['neck', 0, 1.3, 0],
  };
  for (const [s, side] of [['L', 1], ['R', -1]]) {
    bones[`arm${s}`] = ['chest', 0.135 * side, 1.18, -0.01]; bones[`elbow${s}`] = [`arm${s}`, 0.285 * side, 1.0, -0.01]; bones[`hand${s}`] = [`elbow${s}`, 0.42 * side, 0.84, 0.01];
    bones[`leg${s}`] = ['hips', 0.072 * side, 0.76, 0]; bones[`knee${s}`] = [`leg${s}`, 0.076 * side, 0.42, 0.012]; bones[`foot${s}`] = [`knee${s}`, 0.078 * side, 0.08, -0.01];
  }
  return bones;
}
/** Skin, face, arms and legs. Whatever is worn over them comes on top. */
function figure({ skin, sleeve, cuff, trouser, shoe, legs = [0.066, 0.044, 0.034], arms = [0.043, 0.036, 0.03] }) {
  return [
    { bone: 'neck', shape: limb(V(0, 1.2, -0.008), V(0, 1.33, 0), 0.041, 0.038), color: skin, soft: 0.02 },
    { bone: 'head', shape: egg(V(0, 1.44, 0.012), [0.117, 0.128, 0.12]), color: skin, soft: 0.02 },
    { bone: 'head', shape: egg(V(0, 1.375, 0.035), [0.078, 0.062, 0.078]), color: skin, soft: 0.05 },
    { bone: 'head', shape: egg(V(0, 1.418, 0.134), [0.0095, 0.0125, 0.013]), color: skin, soft: 0.014 },
    ...both((side) => {
      const s = side > 0 ? 'L' : 'R';
      return [
        { bone: 'head', shape: egg(V(0.114 * side, 1.425, 0.004), [0.016, 0.029, 0.021]), color: skin, soft: 0.01 },
        { bone: `arm${s}`, shape: limb(V(0.125 * side, 1.18, -0.01), V(0.285 * side, 1.0, -0.01), arms[0], arms[1]), color: sleeve, soft: 0.035 },
        { bone: `elbow${s}`, shape: limb(V(0.285 * side, 1.0, -0.01), V(0.4 * side, 0.864, 0.006), arms[1], arms[2]), color: cuff ?? sleeve, soft: 0.012 },
        { bone: `hand${s}`, shape: egg(V(0.436 * side, 0.822, 0.012), [0.024, 0.043, 0.032], [0, 0, 40 * side]), color: skin, soft: 0.014 },
        { bone: `hand${s}`, shape: limb(V(0.425 * side, 0.835, 0.03), V(0.432 * side, 0.808, 0.05), 0.0125, 0.0095), color: skin, soft: 0.01 },
        { bone: `leg${s}`, shape: limb(V(0.07 * side, 0.78, 0), V(0.076 * side, 0.42, 0.012), legs[0], legs[1]), color: trouser, soft: 0.02 },
        { bone: `knee${s}`, shape: limb(V(0.076 * side, 0.42, 0.012), V(0.078 * side, 0.1, -0.008), legs[1], legs[2]), color: trouser, soft: 0.015 },
        { bone: `foot${s}`, shape: egg(V(0.08 * side, 0.034, 0.032), [0.04, 0.036, 0.085]), color: shoe, soft: 0.01 },
      ];
    }),
  ];
}
/** Eyes, brows, mouth and a little red on the cheeks. */
function face({ iris, brow, lash = 1, mouth = '#A6493F' }) {
  return [
    ...both((side) => [
      { bone: 'head', at: V(0.045 * side, 1.44, 0.1165), size: [0.0215, 0.0265, 0.009], turn: [-4, 20 * side, 0], color: '#FFFDF8', wide: 14 },
      { bone: 'head', at: V(0.0445 * side, 1.4375, 0.1215), size: [0.0145, 0.0212, 0.0075], turn: [-4, 20 * side, 0], color: iris, wide: 14 },
      { bone: 'head', at: V(0.0445 * side, 1.4365, 0.1255), size: [0.008, 0.0125, 0.005], turn: [-4, 20 * side, 0], color: '#17100E', wide: 10 },
      { bone: 'head', at: V(0.0495 * side, 1.4455, 0.1295), size: [0.0042, 0.0052, 0.0025], color: '#FFFFFF', wide: 8 },
      { bone: 'head', at: V(0.0465 * side, 1.4645, 0.117), size: [0.0235 * lash, 0.0042 * lash, 0.0075], turn: [0, 20 * side, -3 * side], proud: 0.003, color: '#1F1412', wide: 10 },
      { bone: 'head', at: V(0.0465 * side, 1.489, 0.112), size: [0.021, 0.0042, 0.006], turn: [-12, 22 * side, -1 * side], proud: 0.002, color: brow, wide: 10 },
      { bone: 'head', at: V(0.068 * side, 1.402, 0.0985), size: [0.0165, 0.0095, 0.0045], turn: [0, 36 * side, 0], proud: -0.0025, color: '#E08B72', wide: 10 },
    ]),
    { bone: 'head', at: V(0, 1.3835, 0.1135), size: [0.017, 0.0036, 0.004], turn: [10, 0, 0], proud: 0.0015, color: mouth, wide: 10 },
    ...both((side) => [{ bone: 'head', at: V(0.0155 * side, 1.3862, 0.1115), size: [0.0042, 0.003, 0.004], turn: [0, 0, 35 * side], proud: 0.0015, color: mouth, wide: 6 }]),
  ];
}
/** Movements that every person knows. `down` is how far the arms hang from the pose they are modelled in. */
function manners({ down = 36, stride = 27 }) {
  const arms = (more = {}) => ({ armL: [0, 0, -down], armR: [0, 0, down], elbowL: [-8, 0, 3], elbowR: [-8, 0, -3], ...more });
  return {
    Idle: { seconds: 6, move: (t) => ({ ...arms({ armL: [2 * sin(t), 0, -down + 1.2 * sin(t * 2)], armR: [-2 * sin(t), 0, down - 1.2 * sin(t * 2)] }), hips: [0, 0, 1.6 * sin(t)], legL: [0, 0, -1.6 * sin(t)], legR: [0, 0, -1.6 * sin(t)], spine: [0, 0, -1.2 * sin(t)], chest: [1.1 * sin(t * 2), 0, 0], head: [2 * sin(t * 2, 0.3), 14 * hold(t, 0.1, 0.2, 0.38, 0.5) - 16 * hold(t, 0.58, 0.68, 0.86, 0.97), 0] }) },
    Walk: {
      seconds: 1.04, keys: 24,
      move: (t) => ({
        lift: [0, 0.016 * sin(t * 2, 0.14) - 0.008, 0], hips: [0, 5 * sin(t), 0], spine: [2, -4 * sin(t), 0], chest: [0, -4 * sin(t), 0], head: [-1, 3 * sin(t), 0],
        legL: [-stride * sin(t), 0, 0], legR: [stride * sin(t), 0, 0], kneeL: [6 + 50 * Math.max(0, sin(t, 0.2)) ** 1.4, 0, 0], kneeR: [6 + 50 * Math.max(0, sin(t, 0.7)) ** 1.4, 0, 0],
        footL: [-6 + 16 * Math.max(0, -sin(t, 0.04)), 0, 0], footR: [-6 + 16 * Math.max(0, sin(t, 0.04)), 0, 0],
        armL: [stride * 0.85 * sin(t), 0, -down], armR: [-stride * 0.85 * sin(t), 0, down], elbowL: [-16 - 10 * Math.max(0, -sin(t)), 0, 3], elbowR: [-16 - 10 * Math.max(0, sin(t)), 0, -3],
      }),
    },
    Wave: {
      seconds: 2.4, keys: 36,
      move: (t) => ({ ...arms({ armR: [-6, 0, -76 + 3 * sin(t * 3)], elbowR: [0, -10, -62 + 21 * sin(t * 3)], handR: [0, 0, -8 + 12 * sin(t * 3, -0.12)] }), hips: [0, 0, -1.5], legL: [0, 0, 1.5], legR: [0, 0, 1.5], spine: [0, 0, 2.5], chest: [1 * sin(t), 0, 1.5], head: [1.5 * sin(t * 2), 0, 5 + 1.5 * sin(t)] }),
    },
    // On something about 0.36 m high, with the hands held out to the warmth.
    Sit: {
      seconds: 6,
      move: (t) => ({
        lift: [0, -0.375, -0.05], spine: [9, 0, 0], chest: [7 + 1.2 * sin(t * 2), 0, 0], head: [-4 + 2 * sin(t), 13 * hold(t, 0.3, 0.4, 0.6, 0.72), 0],
        legL: [-84, 7, 0], legR: [-84, -7, 0], kneeL: [80, 0, 0], kneeR: [80, 0, 0], footL: [4, 0, 0], footR: [4, 0, 0],
        armL: [-38 + 2 * sin(t * 2), 0, -down], armR: [-38 - 2 * sin(t * 2), 0, down], elbowL: [-52 + 5 * sin(t * 3), 0, 8], elbowR: [-52 - 5 * sin(t * 3), 0, -8],
      }),
    },
  };
}
/** A skirt or the tail of a shirt follows the thigh on its side, more the lower it hangs. */
const hang = (top, low, most = 0.72) => (p) => {
  const t = Math.max(0, Math.min(1, (top - p.y) / (top - low))) ** 1.2 * most, side = smooth(-0.09, 0.09, p.x);
  return { hips: 1 - t, legL: t * side, legR: t * (1 - side) };
};

makers.meera = () => {
  const skin = '#E0AE85', hair = '#382523', dress = '#E2725B', trim = '#F6C453', scarf = '#2F8F83', cream = '#F5E9D4';
  const bones = person();
  bones.braid = ['head', 0, 1.36, -0.11]; bones.braidTip = ['braid', 0, 1.16, -0.145];
  const parts = [
    ...figure({ skin, sleeve: dress, cuff: skin, trouser: cream, shoe: '#A8553C', legs: [0.062, 0.043, 0.031], arms: [0.041, 0.033, 0.026] }),
    { bone: 'chest', shape: egg(V(0, 1.13, 0), [0.128, 0.115, 0.088]), color: dress, soft: 0.04 },
    { bone: 'spine', shape: egg(V(0, 0.98, 0), [0.1, 0.12, 0.078]), color: dress, soft: 0.05 },
    { weigh: hang(0.92, 0.44), shape: gown([[0.98, 0.092, 0.074], [0.84, 0.142, 0.116], [0.66, 0.185, 0.16], [0.46, 0.235, 0.21]]), color: dress, soft: 0.02 },
    // A scarf laid round the shoulders, its end down the front.
    { bone: 'chest', shape: egg(V(0, 1.2, 0.004), [0.118, 0.034, 0.092], [8, 0, 0]), color: scarf, soft: 0.012 },
    { weigh: (p) => ({ chest: smooth(0.86, 1.05, p.y), spine: 1 - smooth(0.86, 1.05, p.y) }), shape: limb(V(0.062, 1.19, 0.076), V(0.078, 0.84, 0.112), 0.03, 0.027), color: scarf, soft: 0.01 },
    // Hair: a cap, a fringe parted at the side, a low knot and a long braid.
    { bone: 'head', shape: egg(V(0, 1.476, -0.02), [0.131, 0.128, 0.124]), color: hair, soft: 0.008 },
    { bone: 'head', shape: egg(V(0.038, 1.538, 0.068), [0.085, 0.03, 0.05], [34, 10, -24]), color: hair, soft: 0.02 },
    { bone: 'head', shape: egg(V(-0.066, 1.522, 0.064), [0.056, 0.032, 0.046], [30, -14, 34]), color: hair, soft: 0.02 },
    ...both((side) => [{ bone: 'head', shape: limb(V(0.112 * side, 1.485, 0.045), V(0.117 * side, 1.385, 0.034), 0.019, 0.008), color: hair, soft: 0.014 }]),
    { bone: 'head', shape: egg(V(0, 1.385, -0.105), [0.058, 0.056, 0.044]), color: hair, soft: 0.03 },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ bone: i < 3 ? 'braid' : 'braidTip', shape: egg(V(0.006 * (i % 2 ? 1 : -1), 1.315 - i * 0.056, -0.137 - 0.006 * i), [0.034 - i * 0.0026, 0.036, 0.03 - i * 0.002]), color: hair, soft: 0.008 })),
    { bone: 'braidTip', shape: egg(V(0, 0.978, -0.175), [0.019, 0.014, 0.018]), color: trim, soft: 0.004 },
    { bone: 'braidTip', shape: egg(V(0, 0.944, -0.177), [0.015, 0.032, 0.014]), color: hair, soft: 0.004 },
  ];
  const gold = new Color(trim), light = new Color(cream);
  const dye = (p, up, c) => {
    if (p.y > 0.42 && p.y < 1.0 && Math.hypot(p.x, p.z) > 0.12 && Math.abs(p.x) < 0.27) {
      // Bands and small dots of gold round the hem.
      const round = Math.atan2(p.z, p.x);
      const band = Math.max(smooth(0.006, 0.002, Math.abs(p.y - 0.468) - 0.008), smooth(0.004, 0.001, Math.abs(p.y - 0.528) - 0.002));
      const dot = smooth(0.0085, 0.005, Math.hypot(((((round * 14) / 6.283) % 1) + 1) % 1 - 0.5, (p.y - 0.498) / 0.1 * 1.0) * 0.1);
      const high = p.y > 0.56 ? smooth(0.0095, 0.006, Math.hypot((((((round * 9) / 6.283 + (Math.floor(p.y / 0.07) % 2) * 0.5) % 1) + 1) % 1 - 0.5) * 0.14, ((p.y / 0.07) % 1 - 0.5) * 0.07)) * 0.9 : 0;
      c.lerp(gold, Math.max(band, dot)); c.lerp(light, high);
    }
    // The edge of the sleeve.
    const out = Math.abs(p.x);
    if (out > 0.255 && out < 0.3 && p.y > 0.95 && p.y < 1.05) c.lerp(gold, smooth(0.262, 0.268, out) * smooth(0.294, 0.288, out));
  };
  const extras = [
    ...face({ iris: '#6B3F22', brow: hair, lash: 1.15 }),
    { bone: 'head', at: V(0, 1.488, 0.126), size: [0.0052, 0.0062, 0.003], color: '#B3263A', wide: 8 },
    ...both((side) => [{ bone: 'head', at: V(0.124 * side, 1.392, 0.008), size: [0.0068, 0.0125, 0.0068], color: trim, wide: 8 }, { bone: `elbow${side > 0 ? 'L' : 'R'}`, at: V(0.386 * side, 0.881, 0.004), size: [0.033, 0.0065, 0.033], turn: [0, 0, 41 * side], color: trim, wide: 12 }]),
    // A flower in her hair.
    ...[0, 1, 2, 3, 4].map((i) => ({ bone: 'head', at: V(0.112 + 0.004 * Math.cos(i * 1.257), 1.5 + 0.0145 * Math.sin(i * 1.257), 0.012 + 0.0145 * Math.cos(i * 1.257)), size: [0.006, 0.0105, 0.0105], color: '#FFF3E4', wide: 8 })),
    { bone: 'head', at: V(0.119, 1.5, 0.012), size: [0.006, 0.0065, 0.0065], color: trim, wide: 8 },
  ];
  const clips = manners({ down: 34, stride: 21 });
  const sway = (move, much) => (t) => ({ ...move(t), braid: [3 + much * sin(t * 2), 0, much * 1.3 * sin(t)], braidTip: [2 + much * sin(t * 2, -0.15), 0, much * 1.6 * sin(t, -0.12)] });
  for (const [name, clip] of Object.entries(clips)) clip.move = sway(clip.move, name === 'Walk' ? 7 : 1.5);
  return { name: 'Meera', bones, parts, extras, dye, cell: 0.0105, clips, height: { box: [0.52, 1.66, [-0.27, 0.27]] } };
};

makers.kabir = () => {
  const skin = '#D0986C', hair = '#33231F', kurta = '#EDE3CC', vest = '#5583B8', trouser = '#8A7560', scarf = '#D9902F', leather = '#7B4A2C';
  const bones = person();
  const parts = [
    ...figure({ skin, sleeve: kurta, trouser, shoe: '#5A3A28', legs: [0.073, 0.052, 0.042], arms: [0.049, 0.042, 0.035] }),
    { bone: 'chest', shape: egg(V(0, 1.125, 0), [0.152, 0.125, 0.1]), color: vest, soft: 0.03 },
    { bone: 'spine', shape: egg(V(0, 0.97, 0), [0.13, 0.13, 0.095]), color: vest, soft: 0.05 },
    { weigh: hang(0.9, 0.56, 0.6), shape: gown([[0.93, 0.124, 0.096], [0.78, 0.15, 0.122], [0.58, 0.172, 0.148]]), color: kurta, soft: 0.012 },
    { bone: 'neck', shape: egg(V(0, 1.232, 0.004), [0.086, 0.034, 0.08], [6, 0, 0]), color: scarf, soft: 0.012 },
    { weigh: (p) => ({ chest: smooth(0.9, 1.08, p.y), spine: 1 - smooth(0.9, 1.08, p.y) }), shape: limb(V(-0.04, 1.215, 0.084), V(-0.052, 0.99, 0.117), 0.026, 0.024), color: scarf, soft: 0.008 },
    // A bag on a strap across the body.
    { bone: 'hips', shape: egg(V(0.185, 0.78, 0.0), [0.038, 0.07, 0.078]), color: leather, soft: 0.006 },
    { bone: 'chest', shape: limb(V(-0.105, 1.2, 0.062), V(0.02, 1.06, 0.112), 0.0105, 0.0105), color: leather, soft: 0.003 },
    { bone: 'spine', shape: limb(V(0.02, 1.06, 0.112), V(0.142, 0.86, 0.06), 0.0105, 0.0105), color: leather, soft: 0.003 },
    // Short tousled hair and a trimmed beard.
    { bone: 'head', shape: egg(V(0, 1.487, -0.022), [0.129, 0.118, 0.12]), color: hair, soft: 0.008 },
    ...[[-0.06, 1.556, 0.062, 28], [-0.015, 1.572, 0.074, 10], [0.034, 1.568, 0.07, -14], [0.076, 1.546, 0.052, -34], [0.0, 1.6, 0.01, 0], [-0.07, 1.58, -0.01, 24], [0.07, 1.582, -0.02, -24]].map(([x, y, z, lean]) => ({ bone: 'head', shape: egg(V(x, y, z), [0.032, 0.03, 0.046], [28, 0, lean]), color: hair, soft: 0.018 })),
    ...both((side) => [{ bone: 'head', shape: limb(V(0.108 * side, 1.47, 0.03), V(0.104 * side, 1.392, 0.03), 0.016, 0.012), color: hair, soft: 0.012 }]),
  ];
  const beard = new Color(hair), edge = new Color('#B99B5F');
  const dye = (p, up, c) => {
    if (p.y > 1.3 && p.y < 1.405 && p.z > 0.0 && Math.abs(p.x) < 0.12) {
      const cheek = 1.348 + 0.42 * Math.max(0, Math.abs(p.x) - 0.03), lip = smooth(0.012, 0.02, Math.hypot(p.x * 0.62, p.y - 1.3835));
      c.lerp(beard, smooth(cheek + 0.012, cheek + 0.002, p.y) * lip * 0.92);
      if (Math.abs(p.x) < 0.034 && p.y > 1.392) c.lerp(beard, smooth(1.3925, 1.396, p.y) * smooth(1.4045, 1.401, p.y) * 0.9);
    }
    if (p.y > 0.55 && p.y < 0.62 && Math.hypot(p.x, p.z) > 0.12) c.lerp(edge, smooth(0.602, 0.599, p.y) * smooth(0.584, 0.587, p.y));
    if (p.y > 0.86 && p.y < 1.2 && p.z > 0.06 && Math.abs(p.x) < 0.006) c.lerp(edge, 0.9);
  };
  const extras = face({ iris: '#4A2F1E', brow: hair, lash: 0.85, mouth: '#94483C' });
  return { name: 'Kabir', bones, parts, extras, dye, cell: 0.0105, clips: manners({ down: 32, stride: 28 }), height: { box: [0.54, 1.7, [-0.24, 0.27]] } };
};

/* ---------- the visitor's own right arm, for the feather level ---------- */
// Made four times as large as life, for the fine shapes. It points up, with the back of the hand to +z; the thumb is at -x.
makers.hand = () => {
  const skin = '#DBA27A', cloth = '#23263A', trim = '#8C86C9', wrap = '#E9E2D2';
  // The sleeve goes on behind the elbow, so that its end is never in view.
  const behind = 1.5, at = (x, y, z) => V(x, y + behind, z);
  const bones = { arm: [null, 0, behind, 0], wrist: ['arm', 0, 1.06 + behind, 0] };
  const parts = [
    { bone: 'arm', shape: limb(at(0, -1.42, 0), at(0, 0.8, 0), 0.25, 0.165), color: cloth, soft: 0.05 },
    { bone: 'arm', shape: limb(at(0, 0.79, 0), at(0, 0.83, 0), 0.187, 0.187), color: trim, soft: 0.012 },
    { bone: 'arm', shape: egg(at(0, 0.93, 0), [0.108, 0.24, 0.088]), color: wrap, soft: 0.02 },
    { bone: 'wrist', shape: egg(at(0.0, 1.09, 0), [0.1, 0.1, 0.075]), color: wrap, soft: 0.05 },
    { bone: 'wrist', shape: egg(at(-0.052, 1.27, 0), [0.106, 0.2, 0.063]), color: skin, soft: 0.05 },
    { bone: 'wrist', shape: egg(at(0.05, 1.255, 0), [0.106, 0.185, 0.06]), color: skin, soft: 0.05 },
    // The ball of the thumb.
    { bone: 'wrist', shape: egg(at(-0.105, 1.18, -0.035), [0.062, 0.115, 0.058], [0, 0, 24]), color: skin, soft: 0.05 },
  ];
  const fingers = { index: [-0.128, 1.43, 0.29, 0.043], middle: [-0.043, 1.45, 0.325, 0.045], ring: [0.043, 1.435, 0.295, 0.043], little: [0.122, 1.395, 0.235, 0.037] };
  for (const [name, [x, y, long, thick]] of Object.entries(fingers)) {
    const lean = x * 0.16, a = at(x, y, 0.004), b = at(x + lean * 0.45, y + long * 0.45, 0), c = at(x + lean * 0.76, y + long * 0.76, -0.004), d = at(x + lean, y + long, -0.01);
    bones[name + '1'] = ['wrist', a.x, a.y, a.z]; bones[name + '2'] = [name + '1', b.x, b.y, b.z]; bones[name + '3'] = [name + '2', c.x, c.y, c.z];
    parts.push(
      { bone: name + '1', shape: limb(at(x * 0.97, y - 0.04, 0.004), b, thick * 1.06, thick), color: skin, soft: 0.02 },
      { bone: name + '2', shape: limb(b, c, thick, thick * 0.92), color: skin, soft: 0.008 },
      { bone: name + '3', shape: limb(c, d, thick * 0.92, thick * 0.78), color: skin, soft: 0.008 },
    );
  }
  bones.thumb1 = ['wrist', -0.12, 1.16 + behind, -0.03]; bones.thumb2 = ['thumb1', -0.215, 1.29 + behind, -0.05]; bones.thumb3 = ['thumb2', -0.265, 1.4 + behind, -0.055];
  parts.push(
    { bone: 'thumb1', shape: limb(at(-0.12, 1.16, -0.03), at(-0.215, 1.29, -0.05), 0.058, 0.05), color: skin, soft: 0.05 },
    { bone: 'thumb2', shape: limb(at(-0.215, 1.29, -0.05), at(-0.265, 1.4, -0.055), 0.05, 0.045), color: skin, soft: 0.01 },
    { bone: 'thumb3', shape: limb(at(-0.265, 1.4, -0.055), at(-0.292, 1.49, -0.055), 0.045, 0.036), color: skin, soft: 0.01 },
  );
  const linen = new Color(wrap), line = new Color('#B9AF9B'), nail = new Color('#F0C9B0'), fold = new Color('#171929'), warm = new Color('#C98667');
  const dye = (spot, up, c) => {
    const p = at(spot.x, spot.y - behind * 2, spot.z);
    // Strips of linen round the wrist and over the knuckles, as boxers wear them.
    const knuckles = smooth(1.315, 1.325, p.y) * smooth(1.475, 1.465, p.y) * smooth(-0.2, -0.19, p.x), palm = smooth(1.2, 1.19, p.y) * smooth(0.99, 1.0, p.y);
    c.lerp(linen, Math.max(knuckles, palm));
    if (Math.max(knuckles, palm) > 0.5 || (p.y > 0.86 && p.y < 1.0)) { const strip = ((p.y + p.x * 0.28 + 9) / 0.052) % 1; c.lerp(line, smooth(0.80, 0.97, strip) * 0.75); }
    if (p.y > 1.475) c.lerp(warm, 0.28 * smooth(0.2, 0.9, Math.abs(up.x)));
    if (p.y < 0.79) c.lerp(fold, 0.5 * smooth(0.55, 0.95, Math.sin(p.y * 26 + p.x * 9 + Math.sin(p.z * 14))));
    for (const [x, y, long] of Object.values(fingers)) { const tx = x * 1.15, ty = y + long - 0.012; c.lerp(nail, smooth(1, 0.8, Math.hypot((p.x - tx) / 0.024, (p.y - ty) / 0.034)) * smooth(0.45, 0.65, up.z)); }
  };
  /** Every finger bent so far at its three joints, in degrees, and the thumb laid over them. */
  const bent = (a, b, c, thumb, spread = 0) => () => {
    const pose = { thumb1: thumb[0], thumb2: thumb[1], thumb3: thumb[2] };
    Object.keys(fingers).forEach((name, i) => { pose[name + '1'] = [-a - i * 1.5, 0, spread * (1.5 - i)]; pose[name + '2'] = [-b, 0, 0]; pose[name + '3'] = [-c, 0, 0]; });
    return pose;
  };
  return {
    name: 'Hand', bones, parts, dye, cell: 0.017, height: { box: [0.36, 1.86 + behind, [-0.26, 0.26]] },
    clips: {
      Rest: { seconds: 1, keys: 1, move: bent(20, 26, 16, [[0, 0, -6], [-8, 0, -4], [-10, 0, 0]]) },
      Fist: { seconds: 1, keys: 1, move: bent(82, 98, 62, [[-34, 20, -34], [-22, 0, -46], [-12, 0, -44]]) },
      Open: { seconds: 1, keys: 1, move: bent(-6, 5, 3, [[4, 0, 14], [0, 0, 6], [0, 0, 4]], 7) },
      // Round the handle of a sword, with the wrist bent so that the blade points forward as well as up.
      Grip: { seconds: 1, keys: 1, move: () => ({ ...bent(60, 76, 52, [[-32, 16, -26], [-20, 0, -36], [-12, 0, -36]])(), wrist: [0, 0, -25] }) },
    },
  };
};

/* ---------- writing them ---------- */
const wanted = process.argv.slice(2);
for (const [name, make] of Object.entries(makers)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const { scene, animations, triangles, points } = build(make());
  const file = await new GLTFExporter().parseAsync(scene, { binary: true, animations });
  writeFileSync(fileURLToPath(new URL(`../public/models/${name}.glb`, import.meta.url)), Buffer.from(file));
  console.log(`${name}.glb: ${triangles.toLocaleString('en')} triangles, ${points.toLocaleString('en')} points, ${(file.byteLength / 1024).toFixed(0)} kB, ${animations.map((a) => a.name).join(', ')}`);
}
