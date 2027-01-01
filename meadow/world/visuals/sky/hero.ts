import { AnimationMixer, BufferAttribute, BufferGeometry, DoubleSide, Euler, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, type AnimationAction, type AnimationClip, type Object3D, type SkinnedMesh, type Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { damp } from '../../logic/sky/chance';
import type { Visitor } from '../../logic/sky/visitor';
import { SUN, hex, painting } from './paint';

/** How limbs are held in each state, as turns of the skeleton's bones in radians. */
type Pose = Record<string, [number, number, number]>;
const FALLS: Pose = { armL: [-0.25, 0.1, 1.25], armR: [-0.25, -0.1, -1.25], elbowL: [0, 0, 0.35], elbowR: [0, 0, -0.35], legL: [0.25, 0, 0.2], legR: [0.45, 0, -0.2], kneeL: [0.75, 0, 0], kneeR: [1.05, 0, 0], head: [-0.35, 0, 0], spine: [-0.12, 0, 0] };
/** Sitting on the bell, hands on it behind the back, legs dangling in front. */
const RIDES: Pose = { armL: [0.55, 0, -0.30], armR: [0.55, 0, 0.30], elbowL: [0, 0, -0.1], elbowR: [0, 0, 0.1], legL: [-1.28, 0, 0.16], legR: [-1.22, 0, -0.16], kneeL: [0.75, 0, 0], kneeR: [0.95, 0, 0], head: [0.05, 0, 0], spine: [-0.06, 0, 0] };
/** Flying like a hero: one fist ahead, the other arm along the body, legs together. The body itself is laid along the way one flies. */
const SOARS: Pose = { armL: [0, 0, 2.3], armR: [0.15, 0, 0.45], elbowL: [0, 0, 0.1], elbowR: [0, 0, 0.1], legL: [0.06, 0, -0.03], legR: [0.14, 0, 0.03], kneeL: [0.05, 0, 0], kneeR: [0.45, 0, 0], head: [-0.75, 0, 0], neck: [-0.35, 0, 0], spine: [-0.1, 0, 0] };
/** How high the hips are over the feet, in metres for somebody 1.6 tall. */
const HIPS = 0.8;
const SWIMS: Pose = { armL: [0, 0.3, 0.75], armR: [0, -0.3, -0.75], elbowL: [0, 0, 0.3], elbowR: [0, 0, -0.3], legL: [-0.3, 0, 0.12], legR: [0.3, 0, -0.12], kneeL: [0.6, 0, 0], kneeR: [0.5, 0, 0], head: [-0.1, 0, 0], spine: [0, 0, 0] };

/** The visitor, seen from behind: walks with the movements of the model's file, and falls, hangs and swims with poses of its own. */
export class HeroView {
  readonly object = new Group();
  private readonly lean = new Group();
  private readonly mixer: AnimationMixer;
  private readonly actions: Record<string, AnimationAction> = {};
  private readonly bones: { bone: Object3D; name: string; rest: Quaternion; clip: Quaternion }[] = [];
  private posed = 1;
  private seated = 0;
  /** A cape for flying like a hero, from the shoulders down the back. `uBlows`: how hard the wind pulls at it. */
  private readonly blows = { value: 0 };
  private readonly cape = new Mesh(new PlaneGeometry(1, 1, 12, 18).translate(0, -0.5, 0), painting({
    side: DoubleSide, uniforms: { uBlows: this.blows }, vertexHead: 'uniform float uBlows;\nvarying vec3 vWorld;\nvarying vec2 vAt;\nvarying float vFold;',
    vertex: `float t = -position.y, x = position.x; vAt = vec2(x, t); vFold = sin(x * 15.0 + t * 2.0 - uTime * mix(1.5, 9.0, uBlows)) * 0.045 * t + sin(t * 6.0 - uTime * mix(1.8, 12.0, uBlows) + x * 2.0) * mix(0.03, 0.10, uBlows) * t;
  vec3 p = vec3(x * mix(0.32, 0.78, pow(t, 0.7)), -t * 1.35, -0.11 - 0.16 * sin(min(t * 2.2, 1.57)) - t * mix(0.02, 0.10, uBlows) + vFold - 0.5 * x * x * (1.0 - t)); vWorld = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
    head: 'varying vec3 vWorld;\nvarying vec2 vAt;\nvarying float vFold;',
    fragment: `vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(n, cameraPosition - vWorld) < 0.0) n = -n; vec3 c = mix(${hex('#C81E3A')}, ${hex('#F2484A')}, smoothstep(-0.06, 0.08, vFold)); c = mix(c, ${hex('#FFC94D')}, smoothstep(0.955, 0.965, vAt.y)); gl_FragColor = vec4(misty(lit(c, n, 0.0, 1.0) + c * 0.15, vWorld), 1.0);`,
  }));
  /** Wings of light for a dash. `uOpen`: how far they are spread, 0 to 1; `uBeat`: where they are in their beat. */
  private readonly spread = { value: 0 };
  private readonly beat = { value: 0 };
  private readonly wings = new Mesh(feathers(), painting({
    side: DoubleSide, uniforms: { uOpen: this.spread, uBeat: this.beat },
    vertexHead: 'uniform float uOpen;\nuniform float uBeat;\nattribute vec4 aFeather;\nvarying vec3 vWorld;\nvarying vec3 vAt;\nvarying float vOut;',
    // aFeather: the side, how far out along the arm, the row (0 long, 1 and 2 short ones over it) and a number of its own.
    vertex: `float side = aFeather.x, s = aFeather.y, row = aFeather.z, t = position.y, x = position.x, open = smoothstep(0.0, 1.0, uOpen);
  vAt = vec3(x, t, row); vOut = s;
  vec2 arm = vec2(0.06 + 1.75 * s, 0.50 * sin(min(s * 1.5, 1.0) * 1.57) - 0.28 * s * s); arm.x *= mix(0.15, 1.0, open);
  float turn = mix(0.12, mix(0.15, 1.42, pow(s, 1.25)), open) + (aFeather.w - 0.5) * 0.07; vec2 way = vec2(sin(turn), -cos(turn));
  float size = mix(mix(0.75, 1.75, smoothstep(0.0, 0.8, s)), mix(0.42, 0.62, s) / (0.6 + 0.4 * row), step(0.5, row)) * mix(0.4, 1.0, open);
  float broad = mix(0.17, 0.20, s) * pow(sin(3.1416 * pow(0.06 + 0.94 * t, 1.5)), 0.55);
  vec2 flat2 = arm + way * t * size + vec2(-way.y, way.x) * (x * broad + 0.10 * t * t * size);
  float beat = mix(0.75, 0.16 + 0.34 * sin(uBeat - flat2.x * 0.9), open), deep = 0.13 + 0.035 * row + 0.06 * s * (1.0 - t) + 0.02 * sin(uBeat * 2.0 + aFeather.w * 6.0) * t;
  vec3 p = vec3(side * (flat2.x * cos(beat) + 0.05), flat2.y, -deep - flat2.x * sin(beat));
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);`,
    head: 'uniform float uOpen;\nvarying vec3 vWorld;\nvarying vec3 vAt;\nvarying float vOut;',
    fragment: `float edge = abs(vAt.x) * 2.0, quill = smoothstep(0.10, 0.03, edge), barbs = 0.5 + 0.5 * sin((vAt.y * 9.0 - edge * 2.2) * 6.0);
  vec3 c = mix(${hex('#F4FBFF')}, ${hex('#6FB4FF')}, smoothstep(0.10, 0.65, vAt.y)); c = mix(c, ${hex('#8E6BFF')}, smoothstep(0.40, 0.95, vAt.y) * (0.65 + 0.3 * vOut));
  c *= mix(0.80, 1.0, barbs * 0.5 + 0.5) * mix(0.72, 1.0, smoothstep(1.0, 0.72, edge)) * (1.0 + 0.10 * vAt.z); c += vec3(0.30, 0.34, 0.40) * quill;
  c *= 1.0 + 0.75 * smoothstep(0.5, 1.0, vAt.y) + 0.25 * (1.0 - uOpen); gl_FragColor = vec4(c, 1.0);`,
  }));
  private bank = 0;
  private worn = 0;
  private readonly tall: number;
  private turn = Math.PI;
  private readonly tilt = { ahead: 0, aside: 0 };
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  static async load(file: string, height: number): Promise<HeroView> {
    const { scene, animations } = await new GLTFLoader().loadAsync(`models/${file}`);
    return new HeroView(scene, animations, height);
  }
  private constructor(model: Object3D, clips: AnimationClip[], height: number) {
    model.traverse((part) => {
      part.frustumCulled = false;
      if ((part as SkinnedMesh).isSkinnedMesh) (part as SkinnedMesh).material = skin();
      if ((part as { isBone?: boolean }).isBone) this.bones.push({ bone: part, name: part.name, rest: part.quaternion.clone(), clip: part.quaternion.clone() });
    });
    // The models are about 1.6 metres high as they come.
    this.tall = height / 1.6;
    model.scale.setScalar(this.tall);
    this.lean.add(model, this.cape, this.wings);
    this.cape.frustumCulled = this.wings.frustumCulled = false; this.object.add(this.lean); this.object.name = 'Visitor';
    this.mixer = new AnimationMixer(model);
    for (const clip of clips) this.actions[clip.name] = this.mixer.clipAction(clip);
    for (const name of ['Idle', 'Walk']) this.actions[name]?.play().setEffectiveWeight(name === 'Idle' ? 1 : 0);
  }
  /** `seat`: where the top of the jellyfish is. */
  update(dt: number, visitor: Visitor, time: number, seat: Vector3): void {
    const { at, speed, state } = visitor, fast = Math.hypot(speed.x, speed.z);
    // They slip onto the jellyfish as it opens under them.
    const sits = this.seated = damp(this.seated, state === 'hangs' ? 1 : 0, 8, dt), hips = HIPS * this.tall;
    const y = at.y + (state === 'soars' ? visitor.bob : 0);
    this.object.position.set(at.x + (seat.x - at.x) * sits, y + (seat.y - hips + 0.10 - y) * sits, at.z + (seat.z - at.z) * sits);
    if (fast > 0.6) { let d = Math.atan2(speed.x, speed.z) - this.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); this.turn += d * (1 - Math.exp(-dt * (state === 'stands' ? 10 : state === 'soars' ? 6 : 3.5))); this.bank = damp(this.bank, state === 'soars' ? Math.max(-0.7, Math.min(0.7, d * 1.4)) : 0, 5, dt); } else this.bank = damp(this.bank, 0, 5, dt);
    this.object.rotation.y = this.turn;
    const along = Math.hypot(fast, speed.y), flies = state === 'soars' ? Math.min(1, along / 14) : 0;
    const stands = state === 'stands', k = Math.min(1, fast / (state === 'hangs' ? 40 : 15));
    // Falling they lie on the air, riding they bend forward into the wind.
    this.tilt.ahead = damp(this.tilt.ahead, state === 'soars' ? 0.9 * flies * Math.acos(Math.max(-1, Math.min(1, speed.y / (along || 1)))) : state === 'falls' ? 0.55 + 0.45 * k : state === 'hangs' ? 0.04 * Math.sin(time * 1.3) + 0.22 * k : state === 'swims' ? 0.2 + 0.5 * k : 0, 3, dt);
    this.tilt.aside = damp(this.tilt.aside, stands ? 0 : (state === 'falls' ? 0.10 : 0.03) * Math.sin(time * 0.9) - this.bank, 5, dt);
    const mid = hips; this.lean.rotation.set(this.tilt.ahead, 0, this.tilt.aside); this.lean.position.set(0, mid, 0); this.lean.children[0].position.y = -mid;
    // The wings beat hard as they open and then glide. They take the place of the cape.
    const dashes = visitor.dashes > 0;
    this.spread.value = damp(this.spread.value, dashes ? 1 : 0, dashes ? 9 : 5, dt); this.beat.value += dt * (dashes ? 8 + 9 * Math.max(0, visitor.dashes - 2) : 8);
    this.wings.visible = this.spread.value > 0.02; this.wings.position.set(0, 1.2 * this.tall - mid, 0); this.wings.scale.setScalar(this.tall * 1.25 * Math.min(1, this.spread.value * 3));
    this.worn = damp(this.worn, state === 'soars' && !dashes ? 1 : 0, 7, dt); this.blows.value = flies;
    this.cape.visible = this.worn > 0.02; this.cape.position.set(0, 1.28 * this.tall - mid, 0); this.cape.scale.setScalar(this.tall * this.worn);

    for (const { bone, clip } of this.bones) bone.quaternion.copy(clip);
    const walks = stands ? Math.min(1, fast / 2) : 0, { Idle: idle, Walk: walk } = this.actions;
    walk?.setEffectiveWeight(damp(walk.getEffectiveWeight(), walks, 9, dt)); idle?.setEffectiveWeight(1 - (walk?.getEffectiveWeight() ?? 0)); if (walk) walk.timeScale = Math.max(0.6, fast / 1.9);
    this.mixer.update(dt);
    for (const own of this.bones) own.clip.copy(own.bone.quaternion);
    this.posed = damp(this.posed, stands ? 0 : 1, 7, dt);
    if (this.posed < 0.01) return;
    const pose = state === 'soars' ? SOARS : state === 'hangs' ? RIDES : state === 'swims' ? SWIMS : FALLS, quick = state === 'swims' ? 5 : 2.1;
    for (const { bone, name, rest } of this.bones) {
      const turned = pose[name]; if (!turned) continue;
      const s = Math.sin(time * quick + (name.endsWith('L') ? 0 : 1.9) + name.length) * (state === 'soars' ? 0.05 : state === 'hangs' ? (/arm|elbow/.test(name) ? 0.02 : /knee/.test(name) ? 0.16 : 0.03) : state === 'swims' ? 0.3 : 0.1);
      // Standing still in the air the arms come down.
      const much = state === 'soars' ? 0.12 + 0.88 * flies : 1;
      this.q.setFromEuler(this.e.set(turned[0] * much + (/leg|knee/.test(name) ? s : s * 0.3), turned[1] * much, turned[2] * much + (/arm/.test(name) ? s : 0))).premultiply(rest);
      bone.quaternion.slerp(this.q, this.posed);
    }
  }
}
/** The feathers of both wings, each a narrow strip that the shader lays in its place: one row of long ones and two of short ones over them. */
function feathers(): BufferGeometry {
  const at: number[] = [], own: number[] = [], index: number[] = [], STEPS = 10;
  for (const side of [-1, 1]) for (const [row, many] of [[0, 19], [1, 17], [2, 15]]) for (let i = 0; i < many; i++) {
    const number = (Math.sin(i * 12.9 + row * 78.2) * 43758.5) % 1;
    for (let j = 0; j <= STEPS; j++) for (const x of [-0.5, 0, 0.5]) {
      if (j < STEPS && x < 0.5) { const a = at.length / 3; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      at.push(x, j / STEPS, 0); own.push(side, i / (many - 1), row, Math.abs(number));
    }
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3)).setAttribute('aFeather', new BufferAttribute(new Float32Array(own), 4)).setIndex(index);
}
/** The colours of the model, lit like the meadow's people: soft, with a cool shade. */
function skin(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true, fog: false });
  const sun = `vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN;\nvarying vec3 vW;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvec3 own = normal;\n#ifdef USE_SKINNING\nmat4 b = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix; own = (b * vec4(own, 0.0)).xyz;\n#endif\nvN = normalize(mat3(modelMatrix) * own); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN;\nvarying vec3 vW;')
      .replace('#include <opaque_fragment>', `vec3 n = normalize(vN), paint = diffuseColor.rgb, eye = normalize(cameraPosition - vW); float light = smoothstep(0.02, 0.24, dot(n, ${sun})), up = n.y * 0.5 + 0.5;
        outgoingLight = mix(paint * vec3(0.36, 0.48, 0.60) * mix(1.0, 1.4, up), paint * vec3(1.12, 1.06, 0.96), light); outgoingLight += (paint * 0.5 + ${hex('#BFE9F5')} * 0.25) * pow(1.0 - max(0.0, dot(n, eye)), 3.0) * (0.3 + 0.7 * up);
        #include <opaque_fragment>`);
  };
  return material;
}
