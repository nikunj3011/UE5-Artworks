import { Group, Mesh, PlaneGeometry, type Vector3 } from 'three';
import { seemsFar } from '../logic/illusion';
import type { FeatherLevel } from '../logic/types';
import { paintHole } from './holes';
import type { Loaded } from './model';
import { MODEL_HEIGHT } from './platforms';

/** The things that never seem to come closer: a great black hole, and a stone that floats. */
export class IllusionsView {
  readonly object = new Group();
  private readonly things: { thing: Group; starts: number; size: { value: number } }[];
  private readonly clock = { value: 0 };

  /** `stone` is the model of the platforms at its own height, `MODEL_HEIGHT`. */
  constructor(stone: Loaded, { things, glow }: FeatherLevel['illusions']) {
    this.things = things.map(({ kind, at, radius, starts }, i) => {
      const thing = new Group();
      const size = { value: 1 };
      if (kind === 'hole') {
        // It is drawn flat before the eye and takes its size from this number instead of the group.
        const hole = new Mesh(new PlaneGeometry(2, 2), paintHole(this.clock, size, i * 2.1, glow, radius));
        hole.frustumCulled = false;
        hole.renderOrder = 3;
        thing.add(hole);
      } else {
        // It shrinks toward its middle.
        const rock = stone.object.clone();
        rock.scale.multiplyScalar(radius);
        rock.position.y = (-MODEL_HEIGHT * radius) / 2;
        thing.add(rock);
      }
      thing.position.set(...at);
      this.object.add(thing);
      return { thing, starts, size };
    });
    this.object.name = 'Illusions';
  }

  update(dt: number, eye: Vector3): void {
    // Slow, as something so large would turn.
    this.clock.value += dt * 0.35;
    for (const { thing, starts, size } of this.things) {
      size.value = seemsFar(eye.distanceTo(thing.position), starts);
      thing.scale.setScalar(size.value);
    }
  }
}
