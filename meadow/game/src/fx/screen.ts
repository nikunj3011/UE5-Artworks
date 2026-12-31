import { Color, HalfFloatType, NeutralToneMapping, PerspectiveCamera, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { renderer, scene } from "clay";
import { settings } from "../settings";
import { drawn, updateAtmosphere, veil } from "./atmosphere";

/** From the drawing to the screen: the air of the meadow, a little bloom, soft shoulders and corners, and down to the pixels of the window. */
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 1.05;

const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** What a blow does to the picture. The world folder sets it; as it stands here it changes nothing. */
export const impact = {
    /** The burst of light: how much of it there is, 0 to 1; how far it has come, 0 to 1; a number that sets out its beams; how much wider than high the picture is. */
    uBurst: { value: new Vector4(0, 0, 0, 1) },
    /** Where the blow falls, from 0 to 1 across and up. */
    uBlow: { value: new Vector2(0.5, 0.5) },
    uLight: { value: new Color(1, 1, 1) },
    uDark: { value: new Color(0, 0, 0) },
    /** How much of the scene shows through the burst. */
    uScene: { value: 0.3 },
    /** How much the lens blurs away from the blow and parts the colours. */
    uShock: { value: 0 },
};
/** How much stronger the bloom is than the meadow's own. */
export const flare = { value: 0 };
const lens = new ShaderMaterial({
    uniforms: { tDiffuse: { value: new WebGLRenderTarget(4, 4).texture }, ...impact },
    vertexShader: VERTEX,
    fragmentShader: `
uniform sampler2D tDiffuse;
uniform vec4 uBurst;
uniform vec2 uBlow;
uniform vec3 uLight;
uniform vec3 uDark;
uniform float uScene;
uniform float uShock;
varying vec2 vUv;
float lot(float n) { return fract(sin(n * 12.9898 + uBurst.z * 7.233) * 43758.5453); }
float bell(float x, float wide) { x /= wide; return exp(-x * x); }
/** A blow drawn in light: two rings, four great beams, thin rays and flying dashes. 0 is dark. */
float burst() {
    float t = uBurst.y, out1 = 1.0 - pow(1.0 - t, 2.6), grow = smoothstep(0.0, 0.05, t);
    vec2 q = (vUv - uBlow) * vec2(uBurst.w, 1.0); float r = length(q), a = atan(q.y, q.x), sum = 0.0;
    // The rings, the wide one with a fine comb along its rim.
    float wide = mix(0.15, 0.40, out1), slim = wide * 0.50, comb = 0.005 * sin(a * 170.0);
    sum += bell(r - wide - comb, 0.026) * 1.1 + bell(r - wide, 0.075) * 0.30;
    sum += bell(r - slim, 0.0075) * (0.45 + 0.55 * smoothstep(-0.5, 0.2, sin(a * 2.0 + uBurst.z))) + bell(r - slim, 0.03) * 0.14;
    // Where the wide ring crosses the upright and the level, it flares.
    vec2 p = abs(q);
    sum += exp(-p.y / (0.0025 + 0.030 * bell(p.x - wide, 0.045))) * bell(p.x - wide, 0.13);
    sum += exp(-p.x / (0.0025 + 0.030 * bell(p.y - wide, 0.045))) * bell(p.y - wide, 0.13);
    // The great beams, no two alike, turning very slowly.
    for (int i = 0; i < 4; i++) {
        float n = float(i), way = n * 1.5708 + 0.95 + (lot(n) - 0.5) * 0.9 + 0.10 * t; vec2 d = vec2(cos(way), sin(way));
        float along = dot(q, d), half1 = 0.011 + max(along, 0.0) * mix(0.012, 0.115, lot(n + 4.0) * lot(n + 4.0)), off = abs(q.x * d.y - q.y * d.x);
        sum += (1.0 - smoothstep(half1 * 0.80, half1 + 0.004, off) + 0.30 * exp(-off / (half1 * 1.6 + 0.01))) * step(0.0, along) * smoothstep(grow * 2.2, grow * 2.2 - 0.3, along);
    }
    // Thin rays through the middle.
    for (int i = 0; i < 6; i++) {
        float n = float(i) + 10.0, way = lot(n) * 6.2832 - 0.14 * t; vec2 d = vec2(cos(way), sin(way));
        float along = dot(q, d);
        sum += exp(-abs(q.x * d.y - q.y * d.x) / 0.0028) * step(0.0, along) * smoothstep(0.25 + 0.45 * lot(n + 6.0), 0.02, along) * 0.8;
    }
    // Dashes that fly outward.
    float turn = (a / 6.2832 + 0.5) * 84.0, own = floor(turn), run = r * 5.0 - out1 * 2.2 + lot(own + 30.0) * 9.0, step1 = floor(run);
    float dash = step(0.86, fract(sin(own * 41.3 + step1 * 17.7 + uBurst.z) * 9631.7)) * bell(fract(turn) - 0.5, 0.17) * smoothstep(0.0, 0.3, fract(run)) * smoothstep(1.0, 0.7, fract(run));
    sum += dash * smoothstep(0.22, 0.5, r) * 0.55;
    return sum + bell(r, 0.055) * 1.6 + exp(-r / 0.10) * 0.5;
}
void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    if (uShock > 0.0) {
        vec2 ray = (vUv - uBlow) * uShock * 0.075; vec3 sum = vec3(0.0);
        for (float i = 0.0; i < 7.0; i += 1.0) {
            vec2 at = vUv - ray * i / 6.0;
            sum += vec3(texture2D(tDiffuse, at - ray * 0.22).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at + ray * 0.22).b);
        }
        c = sum / 7.0;
    }
    // Stacked glows roll off by brightness, not by channel, so light keeps its colour instead of going white.
    float peak = max(c.r, max(c.g, c.b));
    if (peak > 0.65) { c *= (0.65 + 0.50 * (1.0 - exp((0.65 - peak) / 0.90))) / peak; }
    vec2 mid = vUv - 0.5;
    c *= 1.0 - dot(mid, mid) * 0.45;
    if (uBurst.x > 0.0) {
        float shown = clamp(burst() + smoothstep(0.01, 0.45, dot(c, vec3(0.30, 0.59, 0.11))) * uScene, 0.0, 1.0);
        c = mix(c, mix(uDark, uLight, shown), uBurst.x);
    }
    gl_FragColor = vec4(c, 1.0);
}`,
    depthTest: false, depthWrite: false,
});

/** Pixels across the drawing for one point of the window: finer than most screens, then blended down, so that grass and leaves have smooth edges. */
const FINE = 1.5;

/** Blends the fine drawing down to the screen's pixels. The composer on its own would keep one pixel of each four and drop the rest. */
const reduce = new ShaderMaterial({
    uniforms: { tDiffuse: { value: new WebGLRenderTarget(4, 4).texture }, uFrom: { value: new Vector2(1, 1) }, uTo: { value: new Vector2(1, 1) } },
    vertexShader: VERTEX,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uFrom;
uniform vec2 uTo;
void main() {
    vec2 at = vUv * uFrom, corner = floor(at - 0.5) + 0.5, reach = 0.9 * max(vec2(1.0), uFrom / uTo);
    vec3 sum = vec3(0.0); float total = 0.0;
    for (int y = -1; y <= 2; y++) {
        for (int x = -1; x <= 2; x++) {
            vec2 spot = corner + vec2(float(x), float(y)), near = max(vec2(0.0), 1.0 - abs(spot - at) / reach);
            near = near * near * (3.0 - 2.0 * near);
            float w = near.x * near.y;
            sum += texture2D(tDiffuse, spot / uFrom).rgb * w; total += w;
        }
    }
    gl_FragColor = vec4(sum / max(total, 0.0001), 1.0);
}`,
    depthTest: false, depthWrite: false,
});

const composer = new EffectComposer(renderer, new WebGLRenderTarget(16, 16, { type: HalfFloatType, depthBuffer: false }));
composer.addPass(new ShaderPass(veil));
const BLOOM = 0.34;
const bloom = new UnrealBloomPass(new Vector2(window.innerWidth, window.innerHeight), BLOOM, 0.55, 0.92);
composer.addPass(bloom);
composer.addPass(new ShaderPass(lens));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(reduce));
let width = 0, height = 0;

export function drawScreen(camera: PerspectiveCamera, day: number, dt: number): void {
    const rich = settings.rich;
    renderer.pixelRatio = Math.min(rich ? 2 : 1.25, window.devicePixelRatio);
    renderer.bloom.enabled = !rich;
    renderer.bloom.threshold = 0.95;
    renderer.bloom.strength = 0.32;
    renderer.bloom.radius = 0.6;
    // Without the passes Clay draws the scene by itself.
    if (!rich) { return; }
    if (width !== window.innerWidth || height !== window.innerHeight) {
        width = window.innerWidth;
        height = window.innerHeight;
        const wide = Math.round(width * FINE), tall = Math.round(height * FINE);
        composer.setPixelRatio(FINE);
        composer.setSize(width, height);
        drawn.setSize(wide, tall);
        reduce.uniforms.uFrom.value.set(wide, tall);
        reduce.uniforms.uTo.value.set(width * renderer.pixelRatio, height * renderer.pixelRatio);
    }
    bloom.strength = BLOOM + flare.value;
    updateAtmosphere(camera, day * day * (3 - 2 * day));
    // The air needs the depth of the drawing, so the scene goes into a target of its own first.
    renderer.setRenderTarget(drawn);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    composer.render(dt);
}
