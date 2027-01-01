import { between, chances, pick } from './chance';

/** How a wall is painted: nothing, windows with crosses, arched ones, wide bands of glass, or timber frames. */
export type Wall = 0 | 1 | 2 | 3 | 4;
/** A piece of a building. `at` is the middle of its underside and `size` its width, height and depth. */
export interface Piece {
  kind: 'box' | 'gable' | 'hip' | 'round' | 'cone' | 'dome' | 'ball' | 'root';
  at: [number, number, number]; size: [number, number, number]; color: string; wall: Wall;
}
export interface Building {
  pieces: Piece[];
  /** What one can stand on: blocks with flat or sloped roofs. `rise` is how much higher the ridge is than the edge. */
  blocks: { x: number; z: number; w: number; d: number; low: number; top: number; rise: number; round: boolean }[];
  /** From its middle to its farthest corner, its height, and how deep the earth hangs below it. */
  radius: number; height: number; deep: number; seed: number;
}

const WALLS = ['#f6e7c8', '#f2b79a', '#e98f74', '#9ed3c6', '#8fb8dd', '#f4d06f', '#d9a7c7', '#fbf6ea', '#b7c98f', '#c98a5e', '#a79bd0', '#e6dccb'];
const ROOFS = ['#c8553d', '#3f6f8f', '#7a4b6b', '#2f7f73', '#d98032', '#56527f', '#8c3b3b', '#4c7a3f'];
const TRIMS = ['#fff6e0', '#6b4a35', '#35506b', '#f2c14e', '#e4ece8'];
const LEAVES = ['#5f9b3c', '#86b84a', '#3f8351'];
const STOREY = 3.3;

/** A building of its own for every number: its blocks, roofs, colours, towers, balconies and what stands on it. */
export function planBuilding(seed: number): Building {
  const chance = chances(seed), pieces: Piece[] = [], blocks: Building['blocks'] = [];
  const first = pick(chance, WALLS), second = pick(chance, WALLS), tiles = pick(chance, ROOFS), trim = pick(chance, TRIMS);
  const wall = pick<Wall>(chance, [1, 1, 2, 3, 4]);
  const character = pick(chance, ['house', 'house', 'tower', 'flats', 'pagoda', 'round', 'pile', 'castle', 'town', 'high'] as const);
  const add = (kind: Piece['kind'], at: Piece['at'], size: Piece['size'], color: string, style: Wall = 0) => void pieces.push({ kind, at, size, color, wall: style });

  /** Gives back how high the roof rises. */
  const roof = (x: number, y: number, z: number, w: number, d: number, kind: string): number => {
    if (kind === 'none') return 0;
    if (kind !== 'flat') {
      const rise = (kind === 'gable' ? w : Math.min(w, d)) * between(chance, 0.34, 0.56);
      add(kind === 'gable' ? 'gable' : 'hip', [x, y, z], [w + 1.4, rise, d + 1.4], tiles);
      if (chance() < 0.65) add('box', [x + w * between(chance, 0.15, 0.3) * (chance() < 0.5 ? -1 : 1), y, z + d * between(chance, -0.3, 0.3)], [1, rise + 1.1, 1], '#a65b46');
      return rise;
    }
    add('box', [x, y, z], [w + 0.7, 0.5, d + 0.7], trim);
    for (const [dx, dz, ww, dd] of [[0, d / 2 + 0.2, w + 0.7, 0.3], [0, -d / 2 - 0.2, w + 0.7, 0.3], [w / 2 + 0.2, 0, 0.3, d + 0.7], [-w / 2 - 0.2, 0, 0.3, d + 0.7]]) add('box', [x + dx, y + 0.5, z + dz], [ww, 0.6, dd], trim);
    // A garden, a water tank or a shed.
    const on = chance(), tx = x + w * 0.2, tz = z - d * 0.2;
    if (on < 0.4) {
      for (let i = 0; i < 5; i++) add('ball', [x + between(chance, -0.38, 0.38) * w, y + 0.3, z + between(chance, -0.38, 0.38) * d], [between(chance, 1.2, 2.4), between(chance, 1.2, 2.6), between(chance, 1.2, 2.4)], pick(chance, [...LEAVES, '#e38fa8']));
    } else if (on < 0.7) {
      for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) add('box', [tx + a, y + 0.5, tz + b], [0.22, 1.5, 0.22], '#6b4a35');
      add('round', [tx, y + 2, tz], [2.6, 2.6, 2.6], '#9a6a48');
      add('cone', [tx, y + 4.6, tz], [3.1, 1.2, 3.1], tiles);
    } else add('box', [x - w * 0.18, y + 0.5, z], [w * 0.32, 2.4, d * 0.4], second, 1);
    return 0;
  };
  /** Gives back the height of its top. */
  const block = (x: number, y: number, z: number, w: number, d: number, floors: number, color: string, top: string): number => {
    const h = floors * STOREY + 0.5;
    add('box', [x, y, z], [w, h, d], color, wall);
    add('box', [x, y, z], [w + 0.35, 0.7, d + 0.35], trim);
    const ledges = chance() < 0.5;
    for (let f = 1; f < floors; f++) {
      if (ledges) add('box', [x, y + f * STOREY, z], [w + 0.22, 0.22, d + 0.22], trim);
      if (chance() > 0.35) continue;
      // A balcony with a rail and sometimes flowers.
      const wide = Math.min(w * 0.5, 4), bx = x + between(chance, -0.2, 0.2) * w, by = y + f * STOREY, front = z + d / 2;
      add('box', [bx, by, front + 0.6], [wide, 0.2, 1.3], trim);
      add('box', [bx, by + 0.2, front + 1.2], [wide, 0.8, 0.12], tiles);
      if (chance() < 0.6) for (let i = -1; i <= 1; i++) add('ball', [bx + i * wide * 0.3, by + 0.8, front + 1.2], [0.9, 0.7, 0.7], pick(chance, ['#e8607a', '#f5c542', '#6fae4a']));
    }
    if (chance() < 0.5 && y === 0) add('gable', [x + w * 0.2, 2.8, z + d / 2 + 0.6], [w * 0.36, 0.7, 1.7], pick(chance, ROOFS));
    const rise = roof(x, y + h, z, w, d, top);
    blocks.push({ x, z, w: w + 0.7, d: d + 0.7, low: y, top: y + h + (top === 'flat' ? 0.5 : 0), rise, round: false });
    return y + h;
  };

  let high = 0;
  if (character === 'house') {
    const w = between(chance, 7, 12), d = between(chance, 7, 11), floors = Math.floor(between(chance, 1, 4));
    high = block(0, 0, 0, w, d, floors, first, pick(chance, ['gable', 'gable', 'hip']));
    if (chance() < 0.75) block(w * 0.5 + 2, 0, between(chance, -1, 1), between(chance, 4, 6), d * 0.7, Math.max(1, floors - 1), second, pick(chance, ['gable', 'hip', 'flat']));
  } else if (character === 'tower') {
    const w = between(chance, 5, 7.5), floors = Math.floor(between(chance, 5, 9));
    high = block(0, 0, 0, w, w, floors, first, 'none');
    high = block(0, high, 0, w + 1.6, w + 1.6, 1, second, pick(chance, ['hip', 'flat']));
    if (chance() < 0.6) block(-w * 0.9, 0, 0, w * 0.9, w * 0.8, Math.floor(floors / 2), second, 'gable');
  } else if (character === 'flats') {
    const w = between(chance, 10, 16), d = between(chance, 7, 10);
    high = block(0, 0, 0, w, d, Math.floor(between(chance, 4, 8)), first, 'flat');
    if (chance() < 0.6) block(-w * 0.35, 0, d * 0.7, w * 0.4, d * 0.6, 2, second, 'flat');
  } else if (character === 'pagoda') {
    let w = between(chance, 9, 13);
    for (let i = Math.floor(between(chance, 3, 6)); i > 0; i--, w *= 0.8) {
      high = block(0, high, 0, w, w, 1, first, 'none');
      add('hip', [0, high - 0.3, 0], [w + 3.4, 1.7, w + 3.4], tiles);
      if (i > 1) high += 0.6;
    }
    add('cone', [0, high + 1, 0], [0.8, 3.2, 0.8], '#f2c14e');
  } else if (character === 'round') {
    const w = between(chance, 6, 10), rise = w * between(chance, 0.6, 1.1);
    high = Math.floor(between(chance, 2, 8)) * STOREY;
    add('round', [0, 0, 0], [w, high, w], first, wall === 4 ? 1 : wall);
    for (let y = 0; y <= high; y += STOREY * 2) add('round', [0, y, 0], [w + 0.5, 0.45, w + 0.5], trim);
    add(pick(chance, ['cone', 'dome'] as const), [0, high, 0], [w + 1.4, rise, w + 1.4], tiles);
    blocks.push({ x: 0, z: 0, w: w + 1, d: w + 1, low: 0, top: high, rise, round: true });
    if (chance() < 0.7) block(w * 0.65, 0, 0, w * 0.7, w * 0.7, 1, second, 'gable');
  } else if (character === 'castle') {
    // A keep in the middle, a wall round it and a round tower at each corner.
    const wide = between(chance, 20, 30), w = wide * between(chance, 0.34, 0.46), half = wide / 2, walls = between(chance, 5, 8);
    high = block(0, 0, 0, w, w, Math.floor(between(chance, 4, 8)), first, pick(chance, ['hip', 'flat', 'gable']));
    block(-w * 0.8, 0, w * 0.3, w * 0.7, w * 0.6, Math.floor(between(chance, 2, 4)), second, 'gable');
    for (const [x, z, ww, dd] of [[0, half, wide, 1.6], [0, -half, wide, 1.6], [half, 0, 1.6, wide], [-half, 0, 1.6, wide]]) {
      add('box', [x, 0, z], [ww, walls, dd], first);
      for (let i = -5; i <= 5; i++) add('box', [x + (ww > dd ? (i / 5.5) * half : 0), walls, z + (ww > dd ? 0 : (i / 5.5) * half)], [1.3, 1, 1.3], trim);
      blocks.push({ x, z, w: ww, d: dd, low: 0, top: walls, rise: 0, round: false });
    }
    for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]]) {
      const r = between(chance, 4, 6), h = walls + between(chance, 2, 12);
      add('round', [x, 0, z], [r, h, r], second, 2); add('round', [x, h - 0.6, z], [r + 0.8, 0.9, r + 0.8], trim); add('cone', [x, h + 0.3, z], [r + 1.4, r * 1.3, r + 1.4], tiles);
      blocks.push({ x, z, w: r + 1, d: r + 1, low: 0, top: h, rise: r * 1.3, round: true });
    }
  } else if (character === 'town') {
    // A handful of streets: blocks of every height on a crooked grid.
    const step = between(chance, 9.5, 12);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      if (chance() < 0.16) { for (let n = 0; n < 3; n++) { const s = between(chance, 2, 4); add('ball', [i * step + between(chance, -2.5, 2.5), 0, k * step + between(chance, -2.5, 2.5)], [s, s * 1.3, s], pick(chance, LEAVES)); } continue; }
      high = Math.max(high, block(i * step + between(chance, -0.8, 0.8), 0, k * step + between(chance, -0.8, 0.8), between(chance, 5.5, 8), between(chance, 5.5, 8), 1 + Math.floor(chance() * chance() * 9), pick(chance, WALLS), pick(chance, ['gable', 'hip', 'flat', 'gable'])));
    }
  } else if (character === 'high') {
    // A tall house that grows narrower in steps, with a spire.
    let w = between(chance, 12, 18);
    for (let i = Math.floor(between(chance, 3, 5)); i > 0; i--, w *= between(chance, 0.66, 0.82)) high = block(0, high, 0, w, w * 0.9, Math.floor(between(chance, 3, 7)), i % 2 ? first : second, i === 1 ? 'hip' : 'flat');
    add('cone', [0, high, 0], [w * 0.3, w * 1.4, w * 0.3], '#f2c14e');
  } else {
    // Cottages piled up crooked on one another.
    let w = between(chance, 9, 13), x = 0, z = 0;
    for (let i = Math.floor(between(chance, 3, 5)); i > 0; i--) {
      high = block(x, high, z, w, w * between(chance, 0.7, 0.95), i === 1 ? 1 : Math.floor(between(chance, 1, 3)), i % 2 ? first : second, i === 1 ? 'gable' : 'flat');
      x += between(chance, -1.6, 1.6); z += between(chance, -1.2, 1.2); w *= between(chance, 0.68, 0.85);
    }
  }
  const radius = Math.max(...blocks.map((b) => Math.hypot(Math.abs(b.x) + b.w / 2, Math.abs(b.z) + b.d / 2))) + 1.5;
  const deep = radius * between(chance, 0.7, 1.2);
  // The ground it was torn out with, and what grows there.
  add('round', [0, -0.9, 0], [radius * 2, 0.9, radius * 2], '#79b04a');
  add('root', [0, -0.9 - deep, 0], [radius * 2, deep, radius * 2], pick(chance, ['#8a6a55', '#7c7468', '#9a7350']));
  for (let i = 0; i < 9; i++) {
    const a = chance() * 6.28, s = between(chance, 1, 2.8);
    add('ball', [Math.cos(a) * radius * 0.9, -0.3, Math.sin(a) * radius * 0.9], [s, s * between(chance, 0.8, 1.5), s], pick(chance, LEAVES));
  }
  blocks.push({ x: 0, z: 0, w: radius * 2, d: radius * 2, low: -deep * 0.5, top: 0, rise: 0, round: true });
  return { pieces, blocks, radius, height: high, deep, seed };
}
