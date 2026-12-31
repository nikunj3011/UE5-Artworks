import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { FeatherLevel, Platform } from '../logic/types';
import type { Loaded } from './model';

/** The model's own height when it is 1 from the middle to the rim. */
export const MODEL_HEIGHT = 0.75;

/** The floating platforms. Those that throw one up have a glowing ring on top and light rising from it, and those one floats above a tall column with rings that climb. */
export class PlatformsView {
  readonly object = new Group();
  private readonly clock = { value: 0 };
  private readonly pads = new Map<Platform, { uPushed: { value: number } }>();

  /** `loaded` is the model at its own height, `MODEL_HEIGHT`. */
  constructor({ object }: Loaded, { platforms, glow, floatGlow }: FeatherLevel['jump']) {
    platforms.forEach((platform, index) => {
      const { x, y, z, r, bounce, float } = platform;
      const stone = object.clone();
      stone.scale.multiplyScalar(r);
      stone.rotation.y = index * 1.9;
      stone.position.set(x, y - MODEL_HEIGHT * r, z);
      this.object.add(stone);
      if (!bounce && !float) return;

      const own = { uClock: this.clock, uPushed: { value: 0 }, uGlow: { value: new Color(float ? floatGlow : glow) } };
      if (bounce) this.pads.set(platform, own);
      const paint = (fragment: string) => new ShaderMaterial({
        uniforms: own, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uClock; uniform float uPushed; uniform vec3 uGlow; varying vec2 vAt;\nvoid main() { float a = 0.0; ${fragment} gl_FragColor = vec4(uGlow, a * (1.0 + 2.5 * uPushed));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
      });
      // Rings that run outward, and a mark that points up from every side.
      const disc = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), paint('float d = length(vAt * 2.0 - 1.0), w = fract(d * 2.2 - uClock * 0.9); a = (exp(-(d - 0.80) * (d - 0.80) / 0.001225) + smoothstep(0.55, 1.0, w) * smoothstep(0.80, 0.2, d) * 0.45) * smoothstep(1.0, 0.92, d);'));
      disc.scale.setScalar(r * 0.92);
      disc.position.set(x, y + 0.02, z);
      const high = float ? float + 2 : 2.4;
      const light = new Mesh(new CylinderGeometry(r * (float ? 0.98 : 0.76), r * (float ? 0.9 : 0.74), high, 40, 1, true), paint(float
        ? `float rise = fract(vAt.y * ${(high / 1.3).toFixed(2)} - uClock * 0.42); a = smoothstep(1.0, 0.55, vAt.y) * (0.07 + 0.42 * smoothstep(0.86, 0.97, rise) * smoothstep(1.0, 0.98, rise));`
        : 'float rise = fract(vAt.y * 1.6 - uClock * 0.7); a = pow(1.0 - vAt.y, 2.0) * (0.16 + 0.20 * smoothstep(0.75, 1.0, rise));'));
      light.position.set(x, y + high / 2, z);
      disc.renderOrder = light.renderOrder = 5;
      this.object.add(disc, light);
    });
    this.object.name = 'Platforms';
  }

  /** It has just thrown somebody up. */
  push(at: { x: number; z: number }): void {
    let nearest: Platform | undefined;
    for (const pad of this.pads.keys()) if (!nearest || Math.hypot(pad.x - at.x, pad.z - at.z) < Math.hypot(nearest.x - at.x, nearest.z - at.z)) nearest = pad;
    const own = nearest && this.pads.get(nearest);
    if (own) own.uPushed.value = 1;
  }

  update(dt: number): void {
    this.clock.value += dt;
    for (const own of this.pads.values()) own.uPushed.value = Math.max(0, own.uPushed.value - dt * 1.6);
  }
}
