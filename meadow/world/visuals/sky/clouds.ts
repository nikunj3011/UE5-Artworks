import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Vector3 } from 'three';
import { between, type Chance } from '../../logic/sky/chance';
import { painting } from './paint';

/** How many puffs a building turns into, and how many seconds they last. */
const PUFFS = 14, LASTS = 15;

/**
 * Heaped summer clouds: each is a pile of soft round puffs that always face the eye, white in the sun and blue underneath.
 * They lie low over the sea, a few drift higher, and great towers stand along the horizon.
 */
export class CloudsView {
  readonly object: Mesh;
  private readonly puffs: { x: number; y: number; z: number; size: number; own: number; high: number; drift: number; born?: number }[] = [];
  private readonly at: InstancedBufferAttribute;
  private readonly own: InstancedBufferAttribute;
  private readonly order: number[];
  private readonly away: Float32Array;
  private readonly spot: Float32Array;
  /** Where the puffs of former buildings begin, for how many buildings there is room, and which is the next. */
  private readonly still: number;
  private readonly room: number;
  private next = 0;
  private clock = 0;

  constructor({ low, high, far }: { low: number; high: number; far: number }, inner: number, chance: Chance, fine: number) {
    const heap = (x: number, y: number, z: number, wide: number, tall: number, count: number, drift: number) => {
      const turn = chance() * 3.14, c = Math.cos(turn), s = Math.sin(turn);
      for (let i = 0; i < count; i++) {
        // Big ones in the middle, small ones at the ends, and a level foot.
        const u = between(chance, -1, 1), v = between(chance, -0.6, 0.6), crown = Math.sqrt(Math.max(0, 1 - u * u)) * (1 - Math.abs(v) * 0.4);
        const size = wide * between(chance, 0.17, 0.30) * (0.55 + 0.6 * crown), up = chance() * crown;
        this.puffs.push({ x: x + (u * c - v * s) * wide * 0.5, y: y + up * tall + size * 0.34, z: z + (u * s + v * c) * wide * 0.5, size, own: chance(), high: Math.min(1, up * 0.85 + 0.15), drift });
      }
    };
    const round = (near: number, out: number) => { const a = chance() * Math.PI * 2, r = Math.sqrt(between(chance, (near / out) ** 2, 1)) * out; return [Math.cos(a) * r, Math.sin(a) * r]; };
    for (let i = 0; i < low; i++) { const [x, z] = round(inner, 1500), wide = between(chance, 130, 330); heap(x, between(chance, 34, 62), z, wide, wide * between(chance, 0.2, 0.42), Math.round(15 * fine), 1); }
    for (let i = 0; i < high; i++) { const [x, z] = round(180, 620), wide = between(chance, 60, 140); heap(x, between(chance, 215, 400), z, wide, wide * 0.24, Math.round(11 * fine), 2.2); }
    for (let i = 0; i < far; i++) { const a = ((i + chance() * 0.7) / far) * Math.PI * 2, r = between(chance, 1900, 2600), wide = between(chance, 620, 1150); heap(Math.cos(a) * r, 40, Math.sin(a) * r, wide, wide * between(chance, 0.45, 0.8), Math.round(26 * fine), 0.3); }

    this.still = this.puffs.length; this.room = fine < 1 ? 14 : 30;
    for (let i = 0; i < this.room * PUFFS; i++) this.puffs.push({ x: 0, y: 0, z: 0, size: 0, own: 0, high: 0, drift: 0, born: -99 });
    const count = this.puffs.length, all = new InstancedBufferGeometry(), card = new PlaneGeometry(2, 2);
    all.setAttribute('position', card.getAttribute('position')); all.setIndex(card.index);
    this.at = new InstancedBufferAttribute(new Float32Array(count * 4), 4); this.own = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    all.setAttribute('aAt', this.at); all.setAttribute('aOwn', this.own); all.instanceCount = count;
    this.order = this.puffs.map((_, i) => i); this.away = new Float32Array(count); this.spot = new Float32Array(count * 5);
    this.object = new Mesh(all, painting({
      transparent: true, depthWrite: false,
      vertexHead: 'attribute vec4 aAt;\nattribute vec3 aOwn;\nvarying vec2 vAt;\nvarying vec3 vOwn;\nvarying vec3 vMid;\nvarying vec3 vRight;\nvarying vec3 vOver;\nvarying float vSize;',
      vertex: `
  vAt = position.xy; vOwn = aOwn; vMid = aAt.xyz; vSize = aAt.w * 1.25;
  vec3 to = normalize(cameraPosition - aAt.xyz); vRight = normalize(cross(abs(to.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), to)); vOver = cross(to, vRight);
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + (vRight * position.x + vOver * position.y) * vSize, 1.0);
  // A puff of a former building counts as nearer than it is, so that no wall cuts through it.
  if (vOwn.y > 1.5) { vOwn.y -= 2.0; vec4 near1 = projectionMatrix * viewMatrix * vec4(aAt.xyz + (vRight * position.x + vOver * position.y) * vSize + to * min(vSize * 1.3, distance(cameraPosition, aAt.xyz) * 0.5), 1.0); gl_Position.z = near1.z / near1.w * gl_Position.w; }`,
      head: 'varying vec2 vAt;\nvarying vec3 vOwn;\nvarying vec3 vMid;\nvarying vec3 vRight;\nvarying vec3 vOver;\nvarying float vSize;',
      fragment: `
  float r = length(vAt); if (r > 1.0) discard;
  vec2 q = vAt * 2.1 + vOwn.x * 37.0; float t = uTime * 0.035;
  float heap = noise2(q + t) * 0.55 + noise2(q * 2.3 - t * 1.6 + 7.0) * 0.28 + noise2(q * 5.1 + t * 2.0) * 0.17;
  float body = 1.0 - r * 1.10 + (heap - 0.5) * 0.95, alpha = smoothstep(0.02, 0.30, body); if (alpha < 0.01) discard;
  vec3 world = vMid + (vRight * vAt.x + vOver * vAt.y) * vSize, front = cross(vRight, vOver); float away = distance(cameraPosition, vMid);
  // A ball with bumps, lit like the painted clouds of the sky.
  vec3 n = normalize(vRight * vAt.x + vOver * vAt.y + front * sqrt(max(0.05, 1.0 - r * r)) * 0.8 + vec3(heap - 0.5, heap - 0.5, 0.5 - heap) * 0.9);
  float tone = clamp(dot(n, uSun) * 0.50 + 0.22 + vOwn.y * 0.34 + (heap - 0.5) * 0.85, 0.0, 1.0);
  vec3 c = mix(vec3(0.40, 0.60, 0.84), vec3(0.66, 0.84, 0.96), smoothstep(0.08, 0.38, tone)); c = mix(c, vec3(0.90, 0.97, 1.01), smoothstep(0.38, 0.62, tone)); c = mix(c, vec3(1.08, 1.06, 1.01), smoothstep(0.66, 0.96, tone));
  // Toward the sun their rims shine.
  c += vec3(0.24, 0.18, 0.10) * pow(max(0.0, dot(normalize(world - cameraPosition), uSun)), 5.0) * smoothstep(0.5, 0.1, body);
  alpha *= smoothstep(vSize * 0.25, vSize * 1.1, away) * 0.96 * vOwn.z;
  gl_FragColor = vec4(mix(c, MIST, smoothstep(700.0, 3600.0, away) * 0.55), alpha);`,
    }));
    this.object.name = 'Clouds'; this.object.frustumCulled = false; this.object.renderOrder = 5;
  }

  /** A building turns into a cloud: puffs swell up all over it, hide it, and drift off upward until they melt away. */
  become({ x, y, z, radius, height, deep }: { x: number; y: number; z: number; radius: number; height: number; deep: number }): void {
    const tall = height + deep, from = this.still + this.next * PUFFS;
    this.next = (this.next + 1) % this.room;
    for (let i = 0; i < PUFFS; i++) {
      const p = this.puffs[from + i], t = (i + 0.5) / PUFFS, a = i * 2.4, out = radius * 0.72 * Math.sqrt(Math.random());
      p.x = x + Math.cos(a) * out; p.y = y - deep * 0.55 + t * tall * 0.9; p.z = z + Math.sin(a) * out;
      p.size = radius * (0.62 + 0.3 * Math.random()) + tall * 0.09; p.own = Math.random(); p.high = 2.2 + 0.75 * t; p.born = this.clock + Math.random() * 0.5;
    }
  }

  /** They are drawn from the farthest to the nearest. */
  update(dt: number, eye: Vector3): void {
    this.clock += dt;
    const { puffs, order, away, clock } = this, at = this.at.array as Float32Array, own = this.own.array as Float32Array, spot = this.spot;
    puffs.forEach((p, i) => {
      let x = p.x, y = p.y, z = p.z, size = p.size, shown = 1;
      if (p.born === undefined) { const a = clock * 0.0009 * p.drift, c = Math.cos(a), s = Math.sin(a); x = p.x * c - p.z * s; z = p.x * s + p.z * c; }
      else {
        const age = clock - p.born, swell = Math.max(0, Math.min(1, age / 1.1)), rest = Math.max(0, age - 1.5);
        size *= swell * (2 - swell) * (1 + rest * 0.02); y += rest * 2.4; x += rest * 1.6; z += rest * 0.6;
        shown = Math.max(0, Math.min(1, age * 2, (LASTS - age) / 5)); if (shown === 0) size = 0;
      }
      spot[i * 5] = x; spot[i * 5 + 1] = y; spot[i * 5 + 2] = z; spot[i * 5 + 3] = size; spot[i * 5 + 4] = shown;
      away[i] = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
    });
    order.sort((a, b) => away[b] - away[a]);
    order.forEach((i, k) => {
      for (let n = 0; n < 4; n++) at[k * 4 + n] = spot[i * 5 + n];
      own[k * 3] = puffs[i].own; own[k * 3 + 1] = puffs[i].high; own[k * 3 + 2] = spot[i * 5 + 4];
    });
    this.at.needsUpdate = this.own.needsUpdate = true;
  }
}
