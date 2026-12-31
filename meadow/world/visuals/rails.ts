import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Rail } from '../logic/rails';
import type { FeatherLevel } from '../logic/types';
import { painted } from './painted';

/** Collects round bars into one shape. */
class Bars {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly along: number[] = [];
  private readonly index: number[] = [];

  /** A bar through these points, `thick` metres from its middle to its side. `from`: how many metres along the rail it begins. */
  add(points: Vector3[], thick: number, sides: number, from = 0, step = 0): void {
    const ahead = new Vector3();
    const side = new Vector3();
    const up = new Vector3();
    points.forEach((point, i) => {
      ahead.copy(points[Math.min(points.length - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
      side.set(0, 1, 0);
      if (Math.abs(ahead.y) > 0.95) side.set(1, 0, 0);
      side.cross(ahead).normalize();
      up.copy(ahead).cross(side);
      const first = this.position.length / 3;
      for (let k = 0; k < sides; k++) {
        const turn = (k / sides) * Math.PI * 2;
        const x = side.x * Math.cos(turn) + up.x * Math.sin(turn);
        const y = side.y * Math.cos(turn) + up.y * Math.sin(turn);
        const z = side.z * Math.cos(turn) + up.z * Math.sin(turn);
        this.position.push(point.x + x * thick, point.y + y * thick, point.z + z * thick);
        this.normal.push(x, y, z);
        this.along.push(from + i * step);
        if (i === points.length - 1) continue;
        const next = first + ((k + 1) % sides);
        this.index.push(first + k, next, first + k + sides, next, next + sides, first + k + sides);
      }
    });
  }

  shape(): BufferGeometry {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    shape.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    shape.setAttribute('aAlong', new BufferAttribute(new Float32Array(this.along), 1));
    shape.setIndex(this.index);
    return shape;
  }
}

const THICK = 0.055;
const LOWER = 0.42;
const EVERY = 1.8;

/** Railings that float in the air: a broad bar to ride on, a thin one below, and posts between them. Light runs along the upper one. */
export class RailsView {
  readonly object = new Group();
  private readonly clock = { value: 0 };
  private readonly ridden = { value: 0 };

  constructor(rails: Rail[], { color, glow }: FeatherLevel['rails']) {
    const iron = new Bars();
    const light = new Bars();
    for (const rail of rails) {
      const upper: Vector3[] = [];
      const lower: Vector3[] = [];
      const many = Math.ceil(rail.long / 0.3);
      for (let i = 0; i <= many; i++) {
        const { x, y, z } = rail.at((i / many) * rail.long);
        // The feet are on top of the bar.
        upper.push(new Vector3(x, y - THICK, z));
        lower.push(new Vector3(x, y - THICK - LOWER, z));
      }
      iron.add(upper, THICK, 10);
      iron.add(lower, 0.028, 7);
      light.add(upper, THICK * 1.35, 10, 0, rail.long / many);
      const posts = Math.round(rail.long / EVERY);
      for (let i = 0; i <= posts; i++) {
        const { x, y, z } = rail.at((i / posts) * rail.long);
        iron.add([new Vector3(x, y - THICK, z), new Vector3(x, y - THICK - LOWER - 0.16, z)], 0.032, 7);
      }
    }
    const bars = new Mesh(iron.shape(), painted({ color }));
    bars.castShadow = bars.receiveShadow = true;
    const shine = new Mesh(light.shape(), new ShaderMaterial({
      uniforms: { uClock: this.clock, uRidden: this.ridden, uGlow: { value: new Color(glow) } },
      vertexShader: 'attribute float aAlong; varying float vAlong; varying vec3 vFace; varying vec3 vLook; void main() { vAlong = aAlong; vFace = normal; vec4 at = modelMatrix * vec4(position, 1.0); vLook = cameraPosition - at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
      fragmentShader: `
uniform float uClock; uniform float uRidden; uniform vec3 uGlow; varying float vAlong; varying vec3 vFace; varying vec3 vLook;
void main() {
  float run = fract(vAlong / 9.0 - uClock * (0.35 + 0.5 * uRidden)), pulse = smoothstep(0.70, 0.98, run) * smoothstep(1.0, 0.98, run);
  float soft = max(0.0, dot(normalize(vFace), normalize(vLook)));
  gl_FragColor = vec4(uGlow, (0.16 + 0.75 * pulse + 0.35 * uRidden) * soft);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    }));
    shine.renderOrder = 5;
    this.object.add(bars, shine);
    this.object.name = 'Rails';
  }

  update(dt: number, rides: boolean): void {
    this.clock.value += dt;
    this.ridden.value += ((rides ? 1 : 0) - this.ridden.value) * Math.min(1, dt * 6);
  }
}
