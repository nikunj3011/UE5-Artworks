import { clamp } from './chance';

/**
 * The cat: curled up asleep, seen from above nearly a circle of radius 1. x to the right, y up, z toward its face; the sea is at y = 0.
 * It is described by how far a point is from its skin. The net that is drawn and the heights one walks on are both made from that.
 */
const DEG = Math.PI / 180;
/** Where the face is, for the shader that paints it. */
export const HEAD = { x: -0.13, y: 0.3, z: 0.37, rx: 0.34, ry: 0.27, rz: 0.3 };

/** Much faster than Math.hypot, and this is asked a million times. */
const len = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
const soft = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = len(x / rx, y / ry, z / rz);
  const b = len(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-6 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
}
function limb(px: number, py: number, pz: number, a: number[], b: number[], ra: number, rb: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = clamp(((px - a[0]) * dx + (py - a[1]) * dy + (pz - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return len(px - a[0] - dx * t, py - a[1] - dy * t, pz - a[2] - dz * t) - ra - (rb - ra) * t;
}
/** A bent sausage round the middle, from angle `from` to `to`. `way` and `thick` give how far out it lies and its radius. */
function bow(x: number, y: number, z: number, from: number, to: number, way: (t: number) => number, thick: (t: number) => number, high: number): number {
  const middle = (from + to) / 2;
  let angle = Math.atan2(z, x);
  while (angle < middle - Math.PI) angle += Math.PI * 2;
  while (angle > middle + Math.PI) angle -= Math.PI * 2;
  const t = clamp((angle - from) / (to - from), 0, 1);
  const at = from + (to - from) * t, r = way(t);
  return len(x - Math.cos(at) * r, y - high, z - Math.sin(at) * r) - thick(t);
}
const bump = (t: number, at: number, wide: number): number => Math.exp(-(((t - at) / wide) ** 2));

/** How far a point is from the skin, below 0 inside. */
export function catAt(x: number, y: number, z: number): number {
  const far = len(x, y, z);
  if (far > 1.4) return far - 1.1;
  // The back, from the neck in the west round the north to the hips in the east.
  let d = bow(x, y, z, 150 * DEG, 395 * DEG, () => 0.52, (t) => 0.25 + 0.1 * bump(t, 0.2, 0.2) + 0.13 * bump(t, 0.75, 0.38), 0.07);
  d = soft(d, egg(x, y - 0.02, z + 0.02, 0.5, 0.27, 0.5), 0.1);
  // The haunch and its foot.
  d = soft(d, egg(x - 0.47, y - 0.1, z - 0.27, 0.29, 0.3, 0.29), 0.06);
  d = soft(d, limb(x, y, z, [0.52, 0.03, 0.56], [0.28, 0.03, 0.68], 0.09, 0.1), 0.05);
  // The head with cheeks, muzzle, nose and ears.
  const hx = x - HEAD.x, side = Math.abs(hx);
  let head = egg(hx, y - HEAD.y, z - HEAD.z, HEAD.rx, HEAD.ry, HEAD.rz);
  head = soft(head, egg(side - 0.17, y - 0.2, z - 0.5, 0.15, 0.13, 0.15), 0.08);
  head = soft(head, egg(side - 0.055, y - 0.235, z - 0.655, 0.085, 0.065, 0.075), 0.03);
  head = soft(head, egg(hx, y - 0.29, z - 0.69, 0.035, 0.026, 0.03), 0.012);
  const ear = Math.max(limb(side, y, z, [0.205, 0.45, 0.31], [0.27, 0.71, 0.27], 0.12, 0.03), -limb(side, y, z, [0.215, 0.5, 0.41], [0.275, 0.72, 0.31], 0.085, 0.005));
  head = soft(head, ear, 0.035);
  d = soft(d, head, 0.045);
  // The front paws, and the tail that lies round it all.
  d = soft(d, limb(x, y, z, [-0.44, 0.03, 0.5], [-0.37, 0.03, 0.75], 0.1, 0.095), 0.04);
  d = soft(d, limb(x, y, z, [0.1, 0.03, 0.55], [0.04, 0.03, 0.77], 0.09, 0.09), 0.04);
  return soft(d, bow(x, y, z, 22 * DEG, 112 * DEG, (t) => 0.86 + 0.07 * Math.sin(t * 3), (t) => 0.095 + 0.02 * bump(t, 0.8, 0.25), 0.035), 0.03);
}

export interface CatNet {
  /** Metres. */
  positions: Float32Array; normals: Float32Array; indices: Uint32Array;
  /** The highest skin over each corner of a square grid, -99 where there is none. */
  heights: Float32Array; side: number; cell: number; from: number;
}

/** Makes the net: one point in each box of a grid that the skin passes through, joined to its neighbours. */
export function buildCat(size: number, side: number): CatNet {
  const reach = 1.06, cell = (reach * 2) / (side - 1), low = -0.07, tall = Math.ceil((0.82 - low) / cell) + 1;
  const field = new Float32Array(side * side * tall);
  const at = (i: number, j: number, k: number) => i + side * (k + side * j);
  for (let j = 0; j < tall; j++) for (let k = 0; k < side; k++) for (let i = 0; i < side; i++) {
    const d = catAt(-reach + i * cell, low + j * cell, -reach + k * cell);
    field[at(i, j, k)] = d;
    // What is far from the skin need not be exact: take the next ones on trust.
    for (let skip = Math.floor((Math.abs(d) / cell) * 0.45) - 1; skip > 0 && i < side - 1; skip--) field[at(++i, j, k)] = d;
  }
  const points: number[] = [], faces: number[] = [], index = new Int32Array(field.length).fill(-1);
  for (let j = 0; j < tall - 1; j++) for (let k = 0; k < side - 1; k++) for (let i = 0; i < side - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0, inside = 0;
    for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
      if (c & bit) continue;
      const e = c | bit;
      const a = field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], b = field[at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sx += (c & 1) + (bit === 1 ? t : 0); sy += ((c >> 1) & 1) + (bit === 2 ? t : 0); sz += (c >> 2) + (bit === 4 ? t : 0); n++;
    }
    index[at(i, j, k)] = points.length / 3;
    points.push(-reach + (i + sx / n) * cell, low + (j + sy / n) * cell, -reach + (k + sz / n) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, turned: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (turned) faces.push(a, b, c, a, c, d);
    else faces.push(a, c, b, a, d, c);
  };
  for (let j = 1; j < tall - 1; j++) for (let k = 1; k < side - 1; k++) for (let i = 1; i < side - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) quad(index[at(i, j, k)], index[at(i, j - 1, k)], index[at(i, j - 1, k - 1)], index[at(i, j, k - 1)], here);
    if (here !== field[at(i, j + 1, k)] < 0) quad(index[at(i, j, k)], index[at(i, j, k - 1)], index[at(i - 1, j, k - 1)], index[at(i - 1, j, k)], here);
    if (here !== field[at(i, j, k + 1)] < 0) quad(index[at(i, j, k)], index[at(i - 1, j, k)], index[at(i - 1, j - 1, k)], index[at(i, j - 1, k)], here);
  }
  const normals = new Float32Array(points.length), e = 0.004;
  for (let v = 0; v < points.length; v += 3) {
    const [x, y, z] = [points[v], points[v + 1], points[v + 2]];
    const nx = catAt(x + e, y, z) - catAt(x - e, y, z), ny = catAt(x, y + e, z) - catAt(x, y - e, z), nz = catAt(x, y, z + e) - catAt(x, y, z - e);
    const long = len(nx, ny, nz) || 1;
    normals[v] = nx / long; normals[v + 1] = ny / long; normals[v + 2] = nz / long;
  }
  const heights = new Float32Array(side * side).fill(-99);
  for (let k = 0; k < side; k++) for (let i = 0; i < side; i++) for (let j = tall - 2; j >= 0; j--) {
    const a = field[at(i, j, k)], b = field[at(i, j + 1, k)];
    if (a < 0 && b >= 0) { heights[i + side * k] = (low + (j + a / (a - b)) * cell) * size; break; }
  }
  return { positions: new Float32Array(points).map((v) => v * size), normals, indices: new Uint32Array(faces), heights, side, cell: cell * size, from: -reach * size };
}

/** The height of the skin in metres, before the breath; -99 beside the cat. */
export function heightOn({ heights, side, cell, from }: CatNet, x: number, z: number): number {
  const u = (x - from) / cell, v = (z - from) / cell, i = Math.floor(u), k = Math.floor(v);
  if (i < 0 || k < 0 || i >= side - 1 || k >= side - 1) return -99;
  const a = heights[i + side * k], b = heights[i + 1 + side * k], c = heights[i + side * (k + 1)], d = heights[i + 1 + side * (k + 1)];
  if (Math.min(a, b, c, d) < -90) return -99;
  const s = u - i, t = v - k;
  return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
}
