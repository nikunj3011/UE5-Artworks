import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, PlaneGeometry, type IUniform } from 'three';
import { painting } from './paint';

/** One jellyfish 1 wide in the radius of its bell, with its rim at y = 0. `aPart` is 0 for the bell, 1 for its frilled arms and 2 for the threads, and then how far down. */
function shape(): BufferGeometry {
  const at: number[] = [], part: number[] = [], index: number[] = [], sides = 48, rows = 18;
  for (let r = 0; r <= rows; r++) for (let s = 0; s <= sides; s++) {
    // Over the crown, round the rim and a little way up inside.
    const t = r / rows, a = (s / sides) * Math.PI * 2, angle = t * 1.95, out = Math.sin(angle) ** 0.86 * (t > 0.86 ? 1 - (t - 0.86) * 0.9 : 1), y = Math.cos(angle) * 0.86 + 0.06;
    const lobes = 1 + 0.035 * Math.cos(a * 12) * t ** 4;
    at.push(Math.cos(a) * out * lobes, y, Math.sin(a) * out * lobes); part.push(0, t, a);
    if (r < rows && s < sides) { const i = r * (sides + 1) + s, j = i + sides + 1; index.push(i, i + 1, j, i + 1, j + 1, j); }
  }
  const strip = (kind: number, a: number, far: number, long: number, wide: number, steps: number) => {
    const from = at.length / 3, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i <= steps; i++) for (const k of [-1, 1]) { const t = i / steps, w = wide * (kind === 1 ? Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.85)) : 1 - t * 0.85); at.push(c * far - s * w * k, 0.12 - t * long, s * far + c * w * k); part.push(kind, t, a + k * 0.5); }
    for (let i = 0; i < steps; i++) { const j = from + i * 2; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  };
  for (let i = 0; i < 5; i++) strip(1, i * 1.2566 + 0.3, 0.16, 2.3, 0.17, 22);
  for (let i = 0; i < 18; i++) strip(2, (i / 18) * Math.PI * 2, 0.9, 2.1 + 1.5 * ((i * 7) % 5) / 5, 0.022, 22);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
let form: BufferGeometry | undefined;

/** A see-through jellyfish that glows blue and purple. Its bell beats, and its arms and threads trail behind. */
export class JellyfishView {
  readonly object = new Group();
  private readonly beat: IUniform<number>;
  /** The flash of light when somebody comes down on it, and how far the bell is pressed in. */
  private readonly flash = { value: 0 };
  private readonly pressed = { value: 0 };
  private push = 0;
  private readonly drag = { value: [0, 0, 0] };
  constructor(from: number, warm = 0.5) {
    form ??= shape();
    this.beat = { value: from };
    const uniforms = { uBeat: this.beat, uDrag: this.drag, uWarm: { value: warm }, uFlash: this.flash, uPressed: this.pressed };
    const head = `varying vec3 vPart;\nvarying vec3 vUp;\nvarying vec3 vWorld;\nvarying vec3 vOwn;\nuniform float uBeat;\nuniform float uWarm;\nuniform float uFlash;\nuniform float uPressed;`;
    const mesh = new Mesh(form, painting({
      uniforms, side: DoubleSide, transparent: true, depthWrite: false,
      vertexHead: `attribute vec3 aPart;\nuniform vec3 uDrag;\n${head}`,
      vertex: `
  vPart = aPart; vOwn = position; vec3 p = position, n = normal; float down = max(0.0, 0.1 - p.y), beat = sin(uBeat), late = sin(uBeat - 1.1);
  if (aPart.x < 0.5) { float rim = aPart.y * aPart.y; p.xz *= 1.0 - 0.13 * beat * rim + 0.03 * late; p.y *= 1.0 + 0.09 * beat; p.y *= 1.0 - 0.55 * uPressed; p.xz *= 1.0 + 0.24 * uPressed; p.y += 0.03 * sin(aPart.z * 6.0 + uTime * 1.3) * rim * rim; }
  else {
    float t = aPart.y; p.xz *= 1.0 - 0.13 * late * (1.0 - t); float loose = t * (aPart.x < 1.5 ? 0.22 : 0.34);
    p.x += sin(down * 2.3 - uTime * 1.7 + aPart.z * 2.0) * loose; p.z += cos(down * 2.0 - uTime * 1.4 + aPart.z * 3.0) * loose; if (aPart.x < 1.5) p.xz += vec2(sin(down * 11.0 - uTime * 2.2 + aPart.z), cos(down * 9.0 - uTime * 2.0)) * 0.06 * t;
    p.y += 0.08 * late * t;
  }
  p -= uDrag * down * down * 0.10;
  vUp = normalize(mat3(modelMatrix) * n); vWorld = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
      head,
      fragment: `
  vec3 n = normalize(vUp), eye = normalize(cameraPosition - vWorld); float face = abs(dot(n, eye)), rim = pow(1.0 - face, 2.0), pulse = 0.8 + 0.2 * sin(uBeat - 0.6), a; vec3 c;
  vec3 blue = vec3(0.03, 0.36, 1.35), purple = vec3(0.42, 0.07, 1.15), pink = vec3(1.25, 0.20, 1.10);
  if (vPart.x < 0.5) {
    float t = vPart.y; c = mix(blue, purple, smoothstep(0.1, 0.9, t + (uWarm - 0.5) * 0.9 + 0.15 * sin(vPart.z * 3.0)));
    // Ribs that run down the bell, glowing dots between them, and four rings at its heart.
    float ribs = smoothstep(0.72, 1.0, abs(cos(vPart.z * 8.0))) * smoothstep(0.15, 0.6, t), dots = smoothstep(0.16, 0.06, length(vec2(fract(vPart.z * 2.546) - 0.5, (fract(t * 9.0) - 0.5) * 0.7))) * step(0.45, hash1(floor(vec2(vPart.z * 2.546, t * 9.0)))) * smoothstep(0.2, 0.5, t) * smoothstep(0.98, 0.8, t);
    float q = mod(vPart.z, 1.5708) - 0.7854, clover = smoothstep(0.07, 0.02, abs(length(vec2(sin(t * 1.95) * sin(q), sin(t * 1.95) * cos(q) - 0.36)) - 0.15)) * step(t, 0.45);
    c += pink * clover * 0.9 + vec3(0.5, 1.1, 1.5) * dots * 0.9 + mix(blue, pink, t) * ribs * 0.35 + vec3(0.55, 0.95, 1.3) * rim * 0.9;
    a = 0.46 + rim * 0.45 + ribs * 0.16 + dots * 0.5 + clover * 0.45 + smoothstep(0.78, 0.95, t) * 0.25;
  } else if (vPart.x < 1.5) { c = mix(pink, blue, vPart.y * 0.8) * (0.9 + 0.3 * sin(vPart.y * 40.0 + vPart.z)); a = 0.62 * (1.0 - vPart.y * vPart.y); }
  else { float bead = smoothstep(0.7, 1.0, sin(vPart.y * 46.0 - uTime * 2.5)); c = mix(purple, blue, vPart.y) * (1.0 + bead * 1.3); a = (0.55 + bead * 0.4) * (1.0 - vPart.y); }
  // Struck, it lights up from the crown down to the tips of its threads.
  float lit1 = uFlash * (vPart.x < 0.5 ? 1.0 : 1.0 - vPart.y * 0.5); c = mix(c, vec3(0.20, 0.75, 1.9), lit1 * 0.45) * (1.0 + 0.45 * lit1); a = mix(a, 1.0, lit1 * 0.4);
  gl_FragColor = vec4(c * pulse * 1.55, clamp(a, 0.0, 0.95) * smoothstep(0.1, 0.9, distance(cameraPosition, vWorld)));`,
    }));
    mesh.renderOrder = 8; mesh.frustumCulled = false;
    // The light it throws into the air around it, which swells with the beat.
    const halo = new Mesh(new PlaneGeometry(2, 2), painting({
      uniforms, transparent: true, depthWrite: false, vertexHead: 'varying vec2 vAt;\nuniform float uFlash;',
      vertex: `vAt = position.xy; vec3 mid = (modelMatrix * vec4(0.0, 0.25, 0.0, 1.0)).xyz, to = normalize(cameraPosition - mid), right = normalize(cross(vec3(0.0, 1.0, 0.0), to)); float size = length(modelMatrix[0].xyz) * (3.1 + 0.3 * uFlash);
  gl_Position = projectionMatrix * viewMatrix * vec4(mid + (right * position.x + cross(to, right) * position.y) * size, 1.0);`,
      head: 'varying vec2 vAt;\nuniform float uBeat;\nuniform float uWarm;\nuniform float uFlash;',
      fragment: `float r = length(vAt), pulse = 0.82 + 0.18 * sin(uBeat - 0.6), near = exp(-r * r * 7.0) * 0.62 + exp(-r * r * 2.6) * 0.20; near *= smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(mix(vec3(0.10, 0.50, 1.75), vec3(0.72, 0.28, 1.75), clamp(uWarm * 0.6 + r * 0.8, 0.0, 1.0)) * (1.1 + 0.5 * pulse + 0.25 * uFlash), min(0.75, near * pulse * (1.0 + 0.45 * uFlash)));`,
    }));
    halo.renderOrder = 6; halo.frustumCulled = false;
    this.object.add(mesh, halo);
    this.object.name = 'Jellyfish';
  }
  /** How high the top of its bell is just now, before it is made larger. */
  get crown(): number { return 0.92 * (1 + 0.09 * Math.sin(this.beat.value)) * (1 - 0.55 * this.pressed.value); }
  /** Somebody comes down on it. */
  struck(): void {
    this.flash.value = 1;
    this.push = 9;
  }
  /** `quick`: how fast the bell beats. `drag`: how the way it moves pulls at its threads. */
  update(dt: number, quick: number, drag: [number, number, number] = [0, 0, 0]): void {
    this.beat.value += dt * quick;
    this.flash.value *= Math.exp(-dt * 1.5);
    // The bell gives way and springs back, trembling for a moment. In small steps, so that a slow picture cannot upset it.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008);
      this.push += (-190 * this.pressed.value - 7 * this.push) * step;
      this.pressed.value += this.push * step;
    }
    this.drag.value = drag;
  }
}
