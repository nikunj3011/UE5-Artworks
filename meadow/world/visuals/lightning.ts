import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { boltShape, type Strike } from '../logic/lightning';
import type { WeatherSettings } from '../logic/types';

const MOST = 120;
/** Metres across for a piece of width 1: the white core, and the light round it. */
const CORE = 0.75;
const GLOW = 9;
/** How long a bolt stands in the sky. */
const STANDS = 0.6;

/** One bolt at a time. Its shape is worked out in logic/lightning.ts. */
export class LightningView {
  readonly object: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly settings: WeatherSettings['lightning'];

  constructor(settings: WeatherSettings['lightning']) {
    this.settings = settings;
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 2 * 12), 3).setUsage(DynamicDrawUsage));
    shape.setAttribute('aAcross', new BufferAttribute(new Float32Array(MOST * 2 * 8), 2).setUsage(DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < MOST * 2; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    shape.setIndex(index);
    this.object = new Mesh(shape, new ShaderMaterial({
      uniforms: { uColor: { value: new Color(settings.color) }, uBright: { value: 0 } },
      vertexShader: `
attribute vec2 aAcross; // -1 to 1 over its breadth; 1 for the core
varying vec2 vAcross;
void main() { vAcross = aAcross; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      // Alpha 0 with colour adds light.
      fragmentShader: `
uniform vec3 uColor;
uniform float uBright;
varying vec2 vAcross;
void main() {
  float d = 1.0 - abs(vAcross.x);
  vec3 c = vAcross.y > 0.5 ? mix(uColor, vec3(1.0), 0.7) * 5.0 * smoothstep(0.0, 0.5, d) : uColor * vec3(0.55, 0.66, 1.0) * 0.30 * d * d;
  gl_FragColor = vec4(c * uBright, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide,
    }));
    this.object.name = 'Lightning';
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    this.object.visible = false;
  }

  /** Builds the bolt of a strike at `foot`, turned to the eye. */
  strike({ index }: Strike, foot: Vector3, eye: Vector3): void {
    const { object } = this;
    const places = object.geometry.getAttribute('position');
    const across = object.geometry.getAttribute('aAcross');
    const pieces = boltShape(index, this.settings.height).slice(0, MOST);
    let n = 0;
    for (const core of [0, 1]) {
      for (const [x0, y0, x1, y1, width] of pieces) {
        const long = Math.max(0.001, Math.hypot(x1 - x0, y1 - y0));
        const half = (width * (core ? CORE : GLOW)) / 2;
        const sx = (-(y1 - y0) / long) * half;
        const sy = ((x1 - x0) / long) * half;
        for (const [x, y, side] of [[x0, y0, -1], [x0, y0, 1], [x1, y1, -1], [x1, y1, 1]]) {
          places.setXYZ(n, x + sx * side, y + sy * side, 0);
          across.setXY(n++, side, core);
        }
      }
    }
    places.needsUpdate = across.needsUpdate = true;
    object.geometry.setDrawRange(0, (n / 4) * 6);
    object.position.copy(foot);
    object.rotation.y = Math.atan2(eye.x - foot.x, eye.z - foot.z);
  }

  update(strike: Strike | null, bright: number): void {
    this.object.visible = !!strike?.bolt && strike.age < STANDS;
    this.object.material.uniforms.uBright.value = bright;
  }
}
