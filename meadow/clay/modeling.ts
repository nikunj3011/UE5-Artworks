/** The few shapes models/arena.ts asks of clay/modeling. A part stands on y = 0, centred; `extrude` pulls a flat outline up along y. */
import { BoxGeometry, BufferGeometry, ExtrudeGeometry, Mesh, Shape, Vector2, Vector3 } from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";

export type Part = { name: string; mesh: Mesh; size?: [number, number, number] };
export function units(_: string): void {}
export function remove(part: Part): void { part.mesh.geometry.dispose(); }
export function box(name: string, w: number, d: number, h: number): Part {
  return { name, mesh: new Mesh(new BoxGeometry(w, h, d).translate(0, h / 2, 0)), size: [w, d, h] };
}
export function chamfer(part: Part, by: number): Part {
  const [w, d, h] = part.size!, points: Vector3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (const face of [0, 1, 2]) {
    const cut = (axis: number) => (axis === face ? 0 : by);
    points.push(new Vector3(x * (w / 2 - cut(0)), h / 2 + y * (h / 2 - cut(1)), z * (d / 2 - cut(2))));
  }
  return { ...part, mesh: new Mesh(new ConvexGeometry(points)) };
}
export function poly(points: Vector2[]): Shape { return new Shape(points); }
/** Lettering is left out: three.js needs a font file for it. */
export function text(_words: string, _size: number): Shape { return new Shape(); }
export function extrude(name: string, shape: Shape, depth: number): Part {
  let g: BufferGeometry = new BoxGeometry(0, 0, 0);
  if (shape.curves.length > 0) g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
  return { name, mesh: new Mesh(g) };
}
