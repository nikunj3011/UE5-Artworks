import { AdditiveBlending, BoxGeometry, Color, Group, Mesh, ShaderMaterial } from 'three';
import type { FeatherLevel } from '../logic/types';
import { painted } from './painted';

/** Dark cubes that tumble slowly in the air, with glowing edges. When one pushes somebody away, a second shell bursts from it. */
export class CubesView {
  readonly object = new Group();
  private readonly cubes: { cube: Group; shell: Mesh; pushed: { value: number }; turn: number }[];
  private clock = 0;

  constructor({ at, size, color, glow }: FeatherLevel['cubes']) {
    const box = new BoxGeometry(size, size, size);
    const stone = painted({ color, flatShading: true });
    this.cubes = at.map(([x, y, z], index) => {
      const pushed = { value: 0 };
      const edges = (shell: boolean) => new ShaderMaterial({
        uniforms: { uPushed: pushed, uGlow: { value: new Color(glow) } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
uniform float uPushed; uniform vec3 uGlow; varying vec2 vAt;
void main() {
  vec2 q = abs(vAt * 2.0 - 1.0); float side = max(q.x, q.y), line = smoothstep(0.88, 0.97, side), soft = smoothstep(0.45, 1.0, side);
  // A square drawn into every face as well.
  float inner = smoothstep(0.05, 0.02, abs(side - 0.52));
  gl_FragColor = vec4(uGlow, ${shell ? '(line * 0.9 + soft * 0.25) * uPushed' : 'line * 0.95 + soft * 0.12 + inner * 0.45 + uPushed * 0.8'});
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      });
      const cube = new Group();
      const body = new Mesh(box, stone);
      body.castShadow = body.receiveShadow = true;
      const lines = new Mesh(box, edges(false));
      lines.scale.setScalar(1.006);
      const shell = new Mesh(box, edges(true));
      lines.renderOrder = shell.renderOrder = 5;
      cube.add(body, lines, shell);
      cube.position.set(x, y, z);
      this.object.add(cube);
      return { cube, shell, pushed, turn: index * 1.7 };
    });
    this.object.name = 'Cubes';
  }

  push(index: number): void {
    this.cubes[index].pushed.value = 1;
  }

  update(dt: number): void {
    this.clock += dt;
    for (const one of this.cubes) {
      const { cube, shell, pushed } = one;
      pushed.value = Math.max(0, pushed.value - dt * 1.8);
      // It spins faster right after a push.
      one.turn += dt * (0.35 + 5 * pushed.value);
      cube.rotation.set(one.turn * 0.7, one.turn, one.turn * 0.4);
      shell.visible = pushed.value > 0;
      shell.scale.setScalar(1 + 2.2 * (1 - pushed.value ** 2));
    }
  }
}
