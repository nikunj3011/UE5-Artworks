/** A small browser stand-in for the parts of Clay Engine that Anime Meadow uses, on top of three.js. */
import {
  AudioContext as ThreeAudioContext, AudioLoader, DirectionalLight, Mesh, Object3D, PerspectiveCamera, Scene, ShaderMaterial,
  Texture, TextureLoader, UniformsLib, UniformsUtils, Vector3, WebGLRenderer,
} from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type KeyboardCode = string;
export const scene = new Scene();

/* ---------- assets ---------- */
const models = new Map<string, { scene: Object3D }>(), textures = new Map<string, Texture>(), sounds = new Map<string, AudioBuffer>();
function found<T>(from: Map<string, T>, path: string): T {
  const it = from.get(path);
  if (it === undefined) throw new Error(`${path} was not preloaded`);
  return it;
}
export const assets = {
  gltf: (path: string) => found(models, path),
  texture: (path: string) => found(textures, path),
  audio: (path: string) => found(sounds, path),
  provide: (path: string, object: Object3D) => void models.set(path, { scene: object }),
};
export async function preload(paths: string[]): Promise<void> {
  await Promise.all(paths.map(async (path) => {
    if (path.endsWith(".glb")) models.set(path, await new GLTFLoader().loadAsync(path));
    else if (path.endsWith(".wav")) sounds.set(path, await new AudioLoader().loadAsync(path));
    else textures.set(path, await new TextureLoader().loadAsync(path));
  }));
}
export const task = { wait: (seconds = 0) => new Promise<void>((done) => setTimeout(done, seconds * 1000)) };

/* ---------- renderer ---------- */
// Clay keeps depth reversed, 1 near and 0 far. three.js can too, where the browser has EXT_clip_control.
const gl = new WebGLRenderer({ antialias: false, reversedDepthBuffer: true, powerPreference: "high-performance" });
document.body.appendChild(gl.domElement);
let drew = false;
const draw = gl.render.bind(gl);
export const renderer = Object.assign(gl, {
  camera: new PerspectiveCamera(),
  bloom: { enabled: false, threshold: 1, strength: 0, radius: 0 },
  render(what: Object3D, camera: PerspectiveCamera) {
    if (what === scene && !drew) { drew = true; prepare(); fitShadows(camera); }
    draw(what, camera);
  },
});
Object.defineProperty(renderer, "pixelRatio", {
  get: () => gl.getPixelRatio(),
  set: (v: number) => { if (v !== gl.getPixelRatio()) gl.setPixelRatio(v); },
});

/** At the same setting Clay's bloom is a third as strong as three.js's, measured against the author's own pictures. */
const BLOOM = 1 / 3;
const glow = UnrealBloomPass.prototype.render;
UnrealBloomPass.prototype.render = function (this: UnrealBloomPass, ...rest: Parameters<typeof glow>) {
  const asked = this.strength;
  this.strength = asked * BLOOM;
  glow.apply(this, rest);
  this.strength = asked;
};

/* ---------- shaders ---------- */
/** Clay works shadows out from `mvPosition`; three.js wants a `worldPosition` that these shaders do not have. */
const SHADOW_VERTEX = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{
  mat3 toWorld = transpose(mat3(viewMatrix));
  vec3 clayAt = toWorld * (mvPosition.xyz - viewMatrix[3].xyz), clayUp = toWorld * transformedNormal;
  for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) {
    vDirectionalShadowCoord[i] = directionalShadowMatrix[i] * vec4(clayAt + clayUp * directionalLightShadows[i].shadowNormalBias, 1.0);
  }
}
#endif`;
/** In Clay the modelMatrix of an instanced mesh already holds the matrix of the instance. */
const INSTANCE = `#ifdef USE_INSTANCING
mat4 clayModelMatrix() { return modelMatrix * instanceMatrix; }
#define modelMatrix clayModelMatrix()
#endif
`;
/** three.js's light code measures a gradient, which a vertex shader cannot do. */
const NO_GRADIENT = `#define dFdx(v) 0.0
#define dFdy(v) 0.0
`;
/** Nothing is lit while shadows are drawn, so there three.js declares no lights. These stand in for them. */
const NO_LIGHTS = `#if NUM_POINT_LIGHTS == 0
struct ClayLight { vec3 position; vec3 color; vec3 direction; float distance; float decay; };
const ClayLight clayDark[1] = ClayLight[1](ClayLight(vec3(0.0), vec3(0.0), vec3(0.0), 1.0, 1.0));
#define pointLights clayDark
#define directionalLights clayDark
#define hemisphereLights clayDark
#define getHemisphereLightIrradiance(light, normal) vec3(0.0)
#endif
`;
/** Words that Clay's shaders may use as names and WebGL's may not. */
const legal = (code: string): string => code.replace(/\bcast\b/g, "clayCast");
const ready = new WeakSet<ShaderMaterial>(), casters = new WeakMap<ShaderMaterial, ShaderMaterial>();

function adapt(m: ShaderMaterial): void {
  ready.add(m);
  if (/\bcolor\.rgb/.test(m.vertexShader)) m.vertexColors = true;
  m.vertexShader = legal(m.vertexShader); m.fragmentShader = legal(m.fragmentShader);
  // Clay casts shadows with a material's own shaders, so what moves in the wind also moves its shadow.
  const caster = new ShaderMaterial({
    uniforms: m.uniforms, side: m.side, vertexColors: m.vertexColors, blending: m.blending,
    vertexShader: INSTANCE + NO_GRADIENT + NO_LIGHTS + m.vertexShader.replace(/#include <shadowmap(_pars)?_vertex>/g, ""),
    fragmentShader: NO_LIGHTS + m.fragmentShader.replace("#include <shadowmap_pars_fragment>", "").replace("#include <shadowmask_pars_fragment>", "float getShadowMask() { return 1.0; }"),
  });
  casters.set(m, caster);
  m.vertexShader = INSTANCE + NO_GRADIENT + m.vertexShader.replace("#include <shadowmap_vertex>", SHADOW_VERTEX);
  if (m.lights) {
    const lights = UniformsUtils.clone(UniformsLib.lights);
    for (const key of Object.keys(lights)) m.uniforms[key] ??= lights[key];
  }
}
function prepare(): void {
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof ShaderMaterial)) return;
    if (!ready.has(o.material)) adapt(o.material);
    if (o.castShadow) o.customDepthMaterial = casters.get(o.material);
  });
}

/* ---------- shadows ---------- */
/** Clay splits the view into cascades. One wide, fine map a little ahead of the camera does here. */
const HALF = 42;
const ahead = new Vector3(), sunward = new Vector3(), right = new Vector3(), over = new Vector3();
function fitShadows(camera: PerspectiveCamera): void {
  scene.traverse((o) => {
    if (!(o instanceof DirectionalLight) || !o.castShadow) return;
    // Twice the size the game asks for each frame, to make up for the missing cascades.
    const size = o.shadow.mapSize.multiplyScalar(2).x;
    sunward.copy(o.position).sub(o.target.position).normalize();
    camera.getWorldDirection(ahead).setY(0).normalize().multiplyScalar(HALF * 0.6).add(camera.position).setY(0);
    // Move in whole texels, or the edges of shadows crawl as one walks.
    const texel = HALF * 2 / size;
    right.set(0, 1, 0).cross(sunward).normalize(); over.copy(sunward).cross(right);
    const a = Math.round(ahead.dot(right) / texel) * texel, b = Math.round(ahead.dot(over) / texel) * texel, c = ahead.dot(sunward);
    o.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(over, b).addScaledVector(sunward, c);
    o.position.copy(o.target.position).addScaledVector(sunward, 90);
    const eye = o.shadow.camera;
    if (eye.right !== HALF) { eye.left = eye.bottom = -HALF; eye.right = eye.top = HALF; eye.near = 1; eye.far = 190; eye.updateProjectionMatrix(); }
  });
}

/* ---------- input ---------- */
const down = new Set<string>(), pressed = new Set<string>(), buttons = new Set<number>();
const pointer = { movementX: 0, movementY: 0, wheelDeltaY: 0, isDown: (b: number) => buttons.has(b) };
/** Not in Clay: a stick on the screen. `x` to the right and `y` ahead, together at most 1 long. */
const stick = { x: 0, y: 0, runs: false };
export const input = {
  keyboard: {
    isDown: (k: string) => down.has(k), justPressed: (k: string) => pressed.has(k),
    /** Not in Clay: a button on the screen that stands for a key goes down or up. */
    hold(k: string, on: boolean) { if (on) { down.add(k); pressed.add(k); } else down.delete(k); },
  },
  pointer, stick,
};
addEventListener("keydown", (e) => { if (!e.repeat) { down.add(e.code); pressed.add(e.code); } if (/^(Space|Arrow|Page)/.test(e.code)) e.preventDefault(); wakeSound(); });
addEventListener("keyup", (e) => down.delete(e.code));
addEventListener("blur", () => { down.clear(); buttons.clear(); looking = null; });
// For a finger only lifting it counts as a tap that may start the sound, wherever on the page it was.
addEventListener("pointerup", wakeSound);
const last = { x: 0, y: 0 };
/** The finger or mouse that looks round. A second finger must not make the view jump. */
let looking: number | null = null;
gl.domElement.addEventListener("pointerdown", (e) => { gl.domElement.setPointerCapture(e.pointerId); wakeSound(); if (looking !== null && looking !== e.pointerId) return; looking = e.pointerId; buttons.add(e.button); last.x = e.clientX; last.y = e.clientY; });
gl.domElement.addEventListener("pointermove", (e) => { if (looking !== null && looking !== e.pointerId) return; pointer.movementX += e.clientX - last.x; pointer.movementY += e.clientY - last.y; last.x = e.clientX; last.y = e.clientY; });
for (const end of ["pointerup", "pointercancel"] as const) gl.domElement.addEventListener(end, (e) => { if (looking === e.pointerId) { looking = null; buttons.clear(); } });
gl.domElement.addEventListener("wheel", (e) => { pointer.wheelDeltaY += e.deltaY; e.preventDefault(); }, { passive: false });
gl.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

/* ---------- sound ---------- */
let muted = false, paused = false;
/** Browsers stay silent until the first key or tap. */
function wakeSound(): void { if (!muted && !paused) void ThreeAudioContext.getContext().resume(); }
function turnSound(): void { const c = ThreeAudioContext.getContext(); void (muted || paused ? c.suspend() : c.resume()); }
export const audio = {
  get muted() { return muted; },
  set muted(v: boolean) { muted = v; turnSound(); },
  /** `rate`: how fast it is played, and with that how high it sounds. */
  playOneShot(buffer: AudioBuffer, volume: number, rate = 1) {
    const c = ThreeAudioContext.getContext();
    if (c.state !== "running") return;
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = volume;
    source.connect(gain).connect(c.destination); source.start();
  },
};

/* ---------- frame loop ---------- */
/** Not in Clay: while it is on, the game stands still and is silent. */
export const pause = {
  get on() { return paused; },
  set on(v: boolean) { paused = v; turnSound(); },
};
type Game = { update?(dt: number): void; lateUpdate?(dt: number): void };
export function run(game: Game): void {
  // The picture is lost with a new size, and must be drawn again even if the game stands still.
  let lost = true;
  const resize = () => { gl.setSize(innerWidth, innerHeight); lost = true; };
  resize(); addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => { lost = true; });
  let before = performance.now();
  gl.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(8 / 60, (now - before) / 1000);
    before = now; drew = false;
    if (paused) { pressed.clear(); pointer.movementX = pointer.movementY = pointer.wheelDeltaY = 0; }
    if (paused && !lost) return;
    lost = false;
    if (!paused) game.update?.(dt);
    game.lateUpdate?.(paused ? 0 : dt);
    // A game that does not draw for itself is drawn by the engine.
    if (!drew) renderer.render(scene, renderer.camera);
    pressed.clear(); pointer.movementX = pointer.movementY = pointer.wheelDeltaY = 0;
  });
}
