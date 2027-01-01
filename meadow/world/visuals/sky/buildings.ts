import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { chances } from '../../logic/sky/chance';
import type { Building, Piece } from '../../logic/sky/buildings';
import type { Falling } from '../../logic/sky/falling';
import { hex, painting, rgb } from './paint';

type Spot = [number, number, number];
/** Gathers the faces of one building. */
class Net {
  readonly position: number[] = []; readonly normal: number[] = []; readonly tint: number[] = [];
  /** Metres across and up the wall, how the wall is painted, and how wide it is. */
  readonly wall: number[] = [];
  face(spots: Spot[], tint: Spot, style = 0, wide = 0, smooth?: Spot[]): void {
    // From its two diagonals, so that it also holds where a side shrinks to a point.
    const [a, b, c] = spots, d = spots[3] ?? a, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(n[0], n[1], n[2]) || 1;
    const across = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of spots.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      this.position.push(...spots[i]);
      if (smooth) this.normal.push(...smooth[i]); else this.normal.push(n[0] / long, n[1] / long, n[2] / long);
      this.tint.push(...tint);
      this.wall.push(across[i][0] * wide, spots[i][1] - spots[0][1], style, wide);
    }
  }
}
function build(net: Net, { kind, at: [x, y, z], size: [w, h, d], color, wall }: Piece, seed: number): void {
  const tint = rgb(color), hw = w / 2, hd = d / 2, top = y + h;
  const ring = (i: number, n: number): [number, number] => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)];
  if (kind === 'box') {
    const foot: [number, number][] = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]];
    for (let i = 0; i < 4; i++) { const [ax, az] = foot[i], [bx, bz] = foot[(i + 1) % 4]; net.face([[x + ax, y, z + az], [x + bx, y, z + bz], [x + bx, top, z + bz], [x + ax, top, z + az]], tint, wall, i % 2 ? d : w); }
    net.face([[x - hw, top, z + hd], [x + hw, top, z + hd], [x + hw, top, z - hd], [x - hw, top, z - hd]], tint);
    net.face([[x - hw, y, z - hd], [x + hw, y, z - hd], [x + hw, y, z + hd], [x - hw, y, z + hd]], tint);
  } else if (kind === 'gable') {
    // Roofs are painted in rows of tiles, which is style 9.
    const e = -0.25;
    net.face([[x + hw, y + e, z + hd], [x + hw, y + e, z - hd], [x, top, z - hd], [x, top, z + hd]], tint, 9, d);
    net.face([[x - hw, y + e, z - hd], [x - hw, y + e, z + hd], [x, top, z + hd], [x, top, z - hd]], tint, 9, d);
    net.face([[x - hw, y + e, z + hd], [x + hw, y + e, z + hd], [x, top, z + hd]], tint); net.face([[x + hw, y + e, z - hd], [x - hw, y + e, z - hd], [x, top, z - hd]], tint);
    net.face([[x - hw, y + e, z - hd], [x + hw, y + e, z - hd], [x + hw, y + e, z + hd], [x - hw, y + e, z + hd]], tint);
  } else if (kind === 'hip') {
    const tw = w > d ? (w - d) / 2 : 0.05 * w, td = d > w ? (d - w) / 2 : 0.05 * d;
    net.face([[x - hw, y, z + hd], [x + hw, y, z + hd], [x + tw, top, z + td], [x - tw, top, z + td]], tint, 9, w); net.face([[x + hw, y, z - hd], [x - hw, y, z - hd], [x - tw, top, z - td], [x + tw, top, z - td]], tint, 9, w);
    net.face([[x + hw, y, z + hd], [x + hw, y, z - hd], [x + tw, top, z - td], [x + tw, top, z + td]], tint, 9, d); net.face([[x - hw, y, z - hd], [x - hw, y, z + hd], [x - tw, top, z + td], [x - tw, top, z - td]], tint, 9, d);
    net.face([[x - tw, top, z + td], [x + tw, top, z + td], [x + tw, top, z - td], [x - tw, top, z - td]], tint); net.face([[x - hw, y, z - hd], [x + hw, y, z - hd], [x + hw, y, z + hd], [x - hw, y, z + hd]], tint);
  } else if (kind === 'ball' || kind === 'dome') {
    const rows = kind === 'ball' ? 6 : 5, n = 12, from = kind === 'ball' ? -Math.PI / 2 : 0;
    const spot = (r: number, i: number): [Spot, Spot] => { const a = from + ((Math.PI / 2 - from) * r) / rows, [c, s] = ring(i, n), out = Math.cos(a), up = Math.sin(a), rough = kind === 'ball' ? 1 + 0.12 * Math.sin(i * 2.6 + r * 1.9 + seed) * out : 1; return [[x + c * out * hw * rough, kind === 'ball' ? y + h / 2 + (up * h) / 2 : y + up * h, z + s * out * hd * rough], [c * out, up, s * out]]; };
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const a = spot(r, i + 1), b = spot(r, i), c = spot(r + 1, i), e = spot(r + 1, i + 1); net.face([a[0], b[0], c[0], e[0]], tint, kind === 'dome' ? 9 : 8, w, [a[1], b[1], c[1], e[1]]); }
  } else {
    // Round things: straight walls, a cone, or the ragged root of earth that hangs below.
    const n = 18, chance = chances(seed + 5), ragged = Array.from({ length: n }, () => 0.75 + chance() * 0.4);
    const rows = kind === 'root' ? 4 : 1, spot = (r: number, i: number): Spot => {
      const [c, s] = ring(i, n), t = r / rows;
      if (kind === 'round') return [x + c * hw, y + t * h, z + s * hd];
      if (kind === 'cone') return [x + c * hw * (1 - t), y + t * h, z + s * hd * (1 - t)];
      const out = (t === 1 ? 1 : t ** 0.6 * ragged[(i + r * 5) % n]) * hw; return [x + c * out, y + t * h + (t > 0 && t < 1 ? (ragged[(i * 3 + r) % n] - 1) * h * 0.3 : 0), z + s * out];
    };
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const a = ring(i, n), b = ring(i + 1, n), lean = kind === 'cone' ? hw / h : 0, smooth = (q: [number, number]): Spot => { const long = Math.hypot(1, lean); return [q[0] / long, lean / long, q[1] / long]; };
      net.face([spot(r, i + 1), spot(r, i), spot(r + 1, i), spot(r + 1, i + 1)], tint, kind === 'cone' ? 9 : kind === 'root' ? 8 : wall, (Math.PI * w) / n, kind === 'root' ? undefined : [smooth(b), smooth(a), smooth(a), smooth(b)]);
    }
    if (kind === 'round') for (let i = 0; i < n; i++) { const a = ring(i, n), b = ring(i + 1, n); net.face([[x, top, z], [x + b[0] * hw, top, z + b[1] * hd], [x + a[0] * hw, top, z + a[1] * hd]], tint); }
  }
}
export function shapeOf(plan: Building): BufferGeometry {
  const net = new Net();
  plan.pieces.forEach((piece, i) => build(net, piece, plan.seed + i));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(net.position), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(net.normal), 3));
  g.setAttribute('aTint', new BufferAttribute(new Float32Array(net.tint), 3)); g.setAttribute('aWall', new BufferAttribute(new Float32Array(net.wall), 4));
  return g;
}

/** Walls with their windows, roofs with their tiles. The windows are painted on: each kind of house has its own. */
export const masonry = () => painting({
  vertexHead: 'attribute vec3 aTint;\nattribute vec4 aWall;\nvarying vec3 vPaint;\nvarying vec4 vWall;\nvarying vec3 vUp;\nvarying vec3 vOwn;\nvarying vec3 vWorld;',
  vertex: `vPaint = aTint; vWall = aWall; vOwn = position; vUp = normalize(mat3(modelMatrix) * normal); vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
  head: `varying vec3 vPaint;\nvarying vec4 vWall;\nvarying vec3 vUp;\nvarying vec3 vOwn;\nvarying vec3 vWorld;
float pane(vec2 p, vec2 half1) { vec2 d = abs(p) - half1; return max(d.x, d.y); }`,
  fragment: `
  vec3 n = normalize(vUp), c = vPaint; float style = floor(vWall.z + 0.5), away = distance(cameraPosition, vWorld), soft = 0.03 + away * 0.0012, glow = 0.0; vec2 b = strokes(vOwn * 0.13, n);
  c *= 1.0 + b.x * 0.42 + b.y * 0.14;
  if (style > 8.5) {
    // Tiles in rows, each row a little set off.
    float row = floor(vOwn.y * 2.6), tile = fract((vWall.x + row * 0.37) * 1.3); c *= (0.80 + 0.28 * fract(vOwn.y * 2.6)) * (0.90 + 0.22 * hash1(vec2(row, floor((vWall.x + row * 0.37) * 1.3)))) * (1.0 - 0.25 * smoothstep(0.10, 0.0, tile) * (1.0 - smoothstep(60.0, 180.0, away)));
  } else if (style > 7.5) c *= 1.0 + b.x * 0.5;
  else if (style > 0.5) {
    float bays = max(1.0, floor(vWall.w / 2.5 + 0.01)), wide = vWall.w / bays, floor1 = floor((vWall.y - 0.3) / 3.3), bay = floor(vWall.x / wide); vec2 p = vec2(mod(vWall.x, wide) - wide * 0.5, vWall.y - 0.3 - floor1 * 3.3 - 1.75); float own = hash1(vec2(bay + floor(vWall.w * 7.0 + 0.37), floor1 + 3.0));
    bool door = floor1 < 0.5 && abs(bay - floor(bays * 0.5)) < 0.5 && style != 3.0; if (door) p.y += 0.55;
    vec2 half1 = door ? vec2(0.62, 1.15) : style == 3.0 ? vec2(wide * 0.44, 0.78) : style == 2.0 ? vec2(0.46, 0.95) : vec2(0.58, 0.78);
    float d = pane(p, half1); if (style == 2.0 && p.y > 0.45) d = max(d, length(p - vec2(0.0, 0.45)) - 0.48);
    float in1 = smoothstep(soft, -soft, d), frame = smoothstep(soft, -soft, d - 0.14) - in1;
    // Dark glass that mirrors the sky, or a warm room.
    bool lit1 = own > 0.62; vec3 glass = mix(${hex('#3C6E91')}, ${hex('#A9DCEB')}, smoothstep(-0.9, 0.9, p.y + p.x * 0.7 + b.x)), room = mix(${hex('#FFB84A')}, ${hex('#FFE9A3')}, smoothstep(-0.8, 0.5, p.y));
    vec3 fill = door ? mix(${hex('#7A4630')}, ${hex('#3E7468')}, step(0.5, own)) : lit1 ? room : glass;
    float bars = style == 3.0 ? smoothstep(0.05, 0.02, abs(mod(p.x + 10.0, 0.95) - 0.47)) : max(smoothstep(0.06, 0.03, abs(p.x)), smoothstep(0.06, 0.03, abs(p.y - 0.15))); if (!door) fill = mix(fill, vec3(0.92, 0.90, 0.82), bars * (1.0 - smoothstep(50.0, 130.0, away)));
    if (style == 4.0) { float beam = min(min(abs(p.x - wide * 0.5), abs(p.x + wide * 0.5)), min(abs(p.y - 1.5), abs(abs(p.x) * 0.9 - 1.1 - p.y * 0.4))); c = mix(c, ${hex('#6B4630')}, smoothstep(0.13 + soft, 0.13, beam)); }
    // Shutters, now and then.
    if (style == 1.0 && !door && own < 0.45) c = mix(c, c * vec3(0.45, 0.62, 0.66), smoothstep(soft, -soft, pane(vec2(abs(p.x) - 0.92, p.y), vec2(0.20, 0.82))));
    c = mix(c, vec3(0.90, 0.86, 0.76), frame); c = mix(c, fill, in1); glow = in1 * (lit1 && !door ? 0.55 : 0.0);
    c *= 1.0 - 0.18 * smoothstep(1.2, 0.0, vWall.y);
  }
  vec3 o = lit(c, n, b.x * 1.3, 1.0) + c * glow;
  gl_FragColor = vec4(misty(o, vWorld), 1.0);`,
});

/** Draws the falling buildings. Each has a net of its own, made when it sets out and thrown away when it is gone. */
export class BuildingsView {
  readonly object = new Group();
  private readonly paint = masonry();
  private readonly meshes = new Map<Falling, Mesh>();
  constructor() { this.object.name = 'Buildings'; }
  update(falling: Falling[], going: Falling[]): void {
    const now = new Set([...falling, ...going]);
    for (const [body, mesh] of this.meshes) if (!now.has(body)) { mesh.geometry.dispose(); this.object.remove(mesh); this.meshes.delete(body); }
    for (const body of now) {
      let mesh = this.meshes.get(body);
      if (!mesh) { mesh = new Mesh(shapeOf(body.plan), this.paint); this.object.add(mesh); this.meshes.set(body, mesh); }
      const { x, y, z, turn, size, scale, clock } = body, rocks = 0.022 / Math.max(1, scale);
      mesh.position.set(x, y, z);
      // They rock a little on the way down.
      mesh.rotation.set(Math.sin(clock * 0.5) * rocks, turn, Math.cos(clock * 0.41) * rocks, 'YXZ');
      mesh.scale.setScalar(size * scale);
    }
  }
}
