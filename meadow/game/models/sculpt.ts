import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, Uint32BufferAttribute, Vector3 } from "three";
import * as s from "clay/modeling";

/** One vertex while it is being painted: position in metres (Y up), normal, uv and linear colour. */
export type Vertex = { x: number; y: number; z: number; nx: number; ny: number; nz: number; u: number; v: number; r: number; g: number; b: number };
export type Paint = (p: Vertex) => void;

/** Triangles lifted out of a modelled part so they can be stamped many times. */
type Stamp = { position: number[]; normal: number[]; uv: number[]; index: number[] };

const at = new Vector3();
const nor = new Vector3();

export function stamp(part: s.Part): Stamp {
    const mesh = part.mesh;
    if (!(mesh instanceof Mesh)) { throw new Error("stamp needs a single mesh: " + part.name); }
    mesh.updateMatrixWorld(true);
    const world = mesh.matrixWorld;
    const geometry = mesh.geometry;
    const p = geometry.getAttribute("position")!;
    const n = geometry.getAttribute("normal")!;
    const t = geometry.getAttribute("uv");
    const out: Stamp = { position: [], normal: [], uv: [], index: [] };
    // Modelled parts repeat a vertex for every triangle. Share the identical ones.
    const seen = new Map<string, number>();
    const slot: number[] = [];
    for (let i = 0; i < p.count; i++) {
        at.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(world);
        nor.set(n.getX(i), n.getY(i), n.getZ(i)).transformDirection(world);
        const u = t === undefined ? 0 : t.getX(i), v = t === undefined ? 0 : t.getY(i);
        const key = `${Math.round(at.x * 2e5)},${Math.round(at.y * 2e5)},${Math.round(at.z * 2e5)},${Math.round(nor.x * 50)},${Math.round(nor.y * 50)},${Math.round(nor.z * 50)},${Math.round(u * 500)},${Math.round(v * 500)}`;
        let k = seen.get(key);
        if (k === undefined) {
            k = out.position.length / 3;
            seen.set(key, k);
            out.position.push(at.x, at.y, at.z);
            out.normal.push(nor.x, nor.y, nor.z);
            out.uv.push(u, v);
        }
        slot.push(k);
    }
    const index = geometry.getIndex();
    if (index !== undefined && index !== null) {
        for (let i = 0; i < index.count; i++) { out.index.push(slot[index.getX(i)]); }
    } else {
        for (const k of slot) { out.index.push(k); }
    }
    s.remove(part);
    return out;
}

/** Collects many painted parts, or the points of one surface, into one mesh. */
export class Sculpt {
    readonly position: number[] = [];
    readonly normal: number[] = [];
    readonly uv: number[] = [];
    readonly color: number[] = [];
    readonly index: number[] = [];

    stamp(source: Stamp, color: Color, matrix: Matrix4, paint?: Paint): void {
        const base = this.position.length / 3, count = source.position.length / 3;
        const p: Vertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, r: 0, g: 0, b: 0 };
        for (let i = 0; i < count; i++) {
            at.set(source.position[i * 3], source.position[i * 3 + 1], source.position[i * 3 + 2]).applyMatrix4(matrix);
            nor.set(source.normal[i * 3], source.normal[i * 3 + 1], source.normal[i * 3 + 2]).transformDirection(matrix);
            p.x = at.x; p.y = at.y; p.z = at.z;
            p.nx = nor.x; p.ny = nor.y; p.nz = nor.z;
            p.u = source.uv[i * 2]; p.v = source.uv[i * 2 + 1];
            p.r = color.r; p.g = color.g; p.b = color.b;
            if (paint !== undefined) { paint(p); }
            this.position.push(p.x, p.y, p.z);
            this.normal.push(p.nx, p.ny, p.nz);
            this.uv.push(p.u, p.v);
            this.color.push(p.r, p.g, p.b);
        }
        for (const i of source.index) { this.index.push(base + i); }
    }

    get triangles(): number { return this.index.length / 3; }

    /** Only the vertices the triangles still use. */
    geometry(): BufferGeometry {
        const remap = new Map<number, number>(), order: number[] = [], index: number[] = [];
        for (const i of this.index) {
            let k = remap.get(i);
            if (k === undefined) { k = order.length; remap.set(i, k); order.push(i); }
            index.push(k);
        }
        const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [];
        for (const i of order) {
            position.push(this.position[i * 3], this.position[i * 3 + 1], this.position[i * 3 + 2]);
            normal.push(this.normal[i * 3], this.normal[i * 3 + 1], this.normal[i * 3 + 2]);
            uv.push(this.uv[i * 2], this.uv[i * 2 + 1]);
            color.push(this.color[i * 3], this.color[i * 3 + 1], this.color[i * 3 + 2], 1);
        }
        const out = new BufferGeometry();
        out.setAttribute("position", new Float32BufferAttribute(position, 3));
        out.setAttribute("normal", new Float32BufferAttribute(normal, 3));
        out.setAttribute("uv", new Float32BufferAttribute(uv, 2));
        out.setAttribute("color", new Float32BufferAttribute(color, 4));
        out.setIndex(new Uint32BufferAttribute(index, 1));
        return out;
    }
}

/* ---------- small maths ---------- */

export function clamp(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }
export function mix(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function smoothstep(a: number, b: number, v: number): number {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}
/** Repeatable random numbers, so every bake gives the same model. */
export class Dice {
    private state: number;
    constructor(seed: number) { this.state = seed; }
    next(): number {
        this.state = (this.state * 16807) % 2147483647;
        return this.state / 2147483647;
    }
    range(a: number, b: number): number { return a + (b - a) * this.next(); }
}
