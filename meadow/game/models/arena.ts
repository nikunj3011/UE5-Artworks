import { Color, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Vector2, Vector3 } from "three";
import { task } from "clay";
import * as s from "clay/modeling";
import { BLOCKS, HALF, RAMPS } from "../src/graybox/layout";
import { Paint, Sculpt, Vertex, mix, smoothstep, stamp } from "./sculpt";

const TILE = 4;

/** Lay the 4 m tile over every face in world space, so the grid measures the arena. */
function tiled(p: Vertex): void {
    if (Math.abs(p.ny) > 0.6) { p.u = p.x / TILE; p.v = -p.z / TILE; }
    else if (Math.abs(p.nx) > Math.abs(p.nz)) { p.u = p.z / TILE; p.v = p.y / TILE; }
    else { p.u = p.x / TILE; p.v = p.y / TILE; }
}

export default async function bake(): Promise<Object3D> {
    s.units("m");
    const surfaces = new Sculpt();
    const labels = new Sculpt();
    const grey = (tone: number): Color => new Color(tone, tone, tone * 1.01);

    // The floor is split into cells so its colour can darken toward the walls.
    const cells = 24, size = (HALF * 2 + 2) / cells;
    const slab = stamp(s.box("Slab", size, size, 0.4));
    for (let i = 0; i < cells; i++) {
        for (let k = 0; k < cells; k++) {
            surfaces.stamp(slab, grey(1), new Matrix4().makeTranslation((i + 0.5) * size - HALF - 1, -0.4, (k + 0.5) * size - HALF - 1), (p) => {
                tiled(p);
                const edge = HALF - Math.max(Math.abs(p.x), Math.abs(p.z));
                const dim = mix(0.62, 1, smoothstep(-0.5, 5, edge));
                p.r *= dim; p.g *= dim; p.b *= dim;
            });
        }
    }
    await task.wait();
    for (const b of BLOCKS) {
        const part = s.chamfer(s.box("Block", b.w, b.d, b.h), 0.03);
        const paint: Paint = (p) => {
            tiled(p);
            const lit = Math.abs(p.nx) + Math.abs(p.ny) + Math.abs(p.nz) > 1.2 ? 1.5 : mix(0.72, 1, smoothstep(0, 1, p.y));
            p.r *= lit; p.g *= lit; p.b *= lit;
        };
        surfaces.stamp(stamp(part), grey(b.tone), new Matrix4().makeTranslation(b.x, 0, b.z), paint);
        if (b.label !== undefined) {
            const front = new Matrix4().makeRotationX(Math.PI / 2).setPosition(b.x, b.h - 0.24, b.z + b.d / 2 - 0.001);
            labels.stamp(stamp(s.extrude("Label", s.text(b.label, 0.20), 0.006)), new Color(0.86, 0.90, 0.88), front);
        }
        await task.wait();
    }
    for (const r of RAMPS) {
        // Side view of the wedge, pulled across its width. It rises toward +Z before turning.
        const side = s.poly([new Vector2(-r.d / 2, 0), new Vector2(r.d / 2, 0), new Vector2(r.d / 2, r.h)]);
        const wedge = stamp(s.extrude("Ramp", side, r.w));
        // These axes must stay right-handed. A mirrored set turns the wedge inside out, and its hidden faces then fight with the floor and the block.
        const lay = new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, -1, 0)).setPosition(r.w / 2, 0, 0);
        const turn = new Matrix4().makeRotationY(r.rise * Math.PI / 2).setPosition(r.x, 0, r.z);
        surfaces.stamp(wedge, grey(0.82), turn.multiply(lay), tiled);
        await task.wait();
    }
    const root = new Group();
    root.name = "Arena";
    for (const [name, part, roughness] of [["Surfaces", surfaces, 0.86], ["Labels", labels, 0.9]] as [string, Sculpt, number][]) {
        const m = new MeshStandardMaterial({ roughness, vertexColors: true });
        m.name = name;
        const mesh = new Mesh(part.geometry(), m);
        mesh.name = name;
        root.add(mesh);
        console.log(name, part.triangles);
    }
    return root;
}
