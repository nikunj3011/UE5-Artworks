/**
 * The plan of a scene, worked out from its number. Scene 0 is the meadow as its author laid it out; every other number moves
 * the path, the clearing, the hills, the trees, the rocks, the flowers and the mountains, all made of the same parts.
 *
 * The same number always gives the same scene. This file reads nothing but the address of the page, so any other may use it.
 */
const TAU = Math.PI * 2;
export const seed = Math.abs(Math.trunc(Number(new URLSearchParams(location.search).get("scene")))) % 1000000 || 0;
export const original = seed === 0;

/** A seeded sequence of numbers from 0 to 1. Each part of the plan has its own, so that a change to one leaves the others alone. */
export function sequence(own: number): () => number {
    let state = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(own, 0x85ebca6b);
    return (): number => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
/** The author's own seed in scene 0, another in every other scene. */
export function sown(theirs: number): number { return original ? theirs : 1 + (theirs + seed * 7919) % 2147483645; }

type Chance = () => number;
const between = (c: Chance, a: number, b: number): number => a + (b - a) * c();
const whole = (c: Chance, a: number, b: number): number => Math.floor(between(c, a, b + 1));
const pick = <T>(c: Chance, of: readonly T[]): T => of[Math.floor(c() * of.length)];
const either = (c: Chance): number => c() < 0.5 ? -1 : 1;

/* ---------- the land ---------- */
const lay = sequence(1);
/** The path winds as two waves: how far each swings, how often and where it begins. */
export const PATH = original ? { a: 2.6, f: 0.11, p: 0.9, b: 0.9, g: 0.27, q: 2.0 }
    : { a: between(lay, 1.8, 4.2), f: between(lay, 0.07, 0.13), p: between(lay, 0, TAU), b: between(lay, 0.5, 1.3), g: between(lay, 0.2, 0.32), q: between(lay, 0, TAU) };
/** Where the waves of the rolling hills begin, and those of the high ground behind them. */
export const ROLL = original ? [1.1, -0.4, 2.0, 0.8, 2.0, 0.3] : [0, 0, 0, 0, 0, 0].map(() => between(lay, 0, TAU));
export function pathX(z: number): number { return PATH.a * Math.sin(z * PATH.f + PATH.p) + PATH.b * Math.sin(z * PATH.g + PATH.q); }

/** The bare ground in the middle: its centre and its two radii. */
export const CLEARING = original ? { x: 0.1, z: -1.9, rx: 10.0, rz: 6.2 }
    : { x: between(lay, -2.5, 2.5), z: between(lay, -4.5, -0.5), rx: between(lay, 6.0, 10.5), rz: between(lay, 4.2, 7.0) };
/** Side paths that leave it: toward +X or -X, where they set out and how far they bend. */
export type Side = { way: number; z: number; bend: number };
export const SIDES: Side[] = original ? [{ way: 1, z: -2.0, bend: 3.2 }]
    : [-1, 1].filter(() => lay() < 0.55).map((way) => ({ way, z: CLEARING.z + between(lay, -1.5, 1.5), bend: between(lay, -5, 5) }));

/** Where the visitor stands at first. Nothing large may stand close by, nor in the way of the view up the path. */
const EYE = { x: 0.4, z: 19 };
export function lane(x: number, z: number): number { return 2.75 - Math.hypot(x - 0.45, Math.max(0, z - 11.6, -z)); }
export function trail(x: number, z: number): number { return 1.30 + 0.40 * Math.sin(z * 0.23) - Math.abs(x - pathX(z)); }
export function clearing(x: number, z: number): number { return (1 - Math.hypot((x - CLEARING.x) / CLEARING.rx, (z - CLEARING.z) / CLEARING.rz)) * Math.min(CLEARING.rx, CLEARING.rz); }
export function sidePath(x: number, z: number): number {
    let most = -9;
    for (const s of SIDES) { if (x * s.way > 0) { most = Math.max(most, 1.15 - Math.abs(z - s.z - s.bend * Math.sin(x * s.way * 0.085))); } }
    return most;
}
/** Metres into the bare ground, without the loose patches and the frayed edge; negative on turf. */
export function worn(x: number, z: number): number { return Math.max(trail(x, z), clearing(x, z), lane(x, z), sidePath(x, z)); }
function inView(x: number, z: number, room: number): boolean {
    const near = Math.hypot(x - EYE.x, z - EYE.z), ahead = EYE.z - z;
    if (near < 7.5 + room) { return true; }
    return ahead > 0 && Math.abs(x - EYE.x) < room + 1.2 + ahead * 0.10;
}

/* ---------- what grows ---------- */
/**
 * The mood of a scene: how often each sort of tree stands by the clearing and on the hills, and which flowers there are most of.
 * Letters are those of trees.ts: O broad, E upright, B birch, P conifer, L yellow-green, l birch of that colour, G golden, g golden birch.
 */
type Mood = { name: string; near: string; hills: string; mixes: number[] };
const MOODS: Mood[] = [
    { name: "Mixed wood", near: "OOOOEGPB", hills: "OOOOEEPPGLB", mixes: [0, 0, 1, 2, 3, 5] },
    { name: "High summer", near: "OOOOOEEL", hills: "OOOOOEEELLB", mixes: [0, 0, 1, 3, 3, 5] },
    { name: "Golden autumn", near: "GGGgOOLP", hills: "GGGGgOOLlEP", mixes: [2, 2, 5, 5, 0] },
    { name: "Birch grove", near: "BBBBlOgE", hills: "BBBBllgOOEP", mixes: [1, 1, 3, 3, 0] },
    { name: "Pine hills", near: "PPPPOOBG", hills: "PPPPPPOOBEG", mixes: [0, 1, 3, 3, 5] },
];
const taste = sequence(2);
const mood = pick(taste, MOODS);
export const title = original ? "The original meadow" : mood.name;

const HUES = { green: ["#569E40", "#4D9A49", "#61A33C", "#3D8846", "#6EAA3A"], gold: ["#D1A724", "#D49D1F", "#CDB129"], lime: ["#89AB2A", "#7DAA30"], pine: ["#2F7658", "#35714C", "#296E5E"], birch: ["#85AC2D", "#61A33C", "#6EAA3A"] };
/** Shapes of crown and leaves a letter may have by the clearing. */
const SORTS: Record<string, { kinds: number[]; leaves: string[] }> = {
    O: { kinds: [0, 1, 2], leaves: HUES.green }, E: { kinds: [3], leaves: HUES.green }, B: { kinds: [5], leaves: HUES.birch }, P: { kinds: [4], leaves: HUES.pine },
    L: { kinds: [0, 1, 3], leaves: HUES.lime }, l: { kinds: [5], leaves: HUES.lime }, G: { kinds: [3, 3, 0, 2], leaves: HUES.gold }, g: { kinds: [5], leaves: HUES.gold },
};

export type Tree = { x: number; z: number; size: number; turn: number; kind: number; leaves?: string };
/** Trees round the clearing, spread to both sides and to the back, each with room for its crown. */
export function planTrees(): Tree[] {
    const c = sequence(3), out: Tree[] = [];
    const wide = (kind: number): number => kind < 3 ? 3.5 : kind === 3 ? 2.2 : 1.9;
    const plant = (x0: number, x1: number, z0: number, z1: number): void => {
        const letter = pick(c, [...mood.near]), sort = SORTS[letter], kind = pick(c, sort.kinds), size = between(c, 0.82, 1.18);
        for (let tries = 0; tries < 60; tries++) {
            const x = between(c, x0, x1), z = between(c, z0, z1), r = Math.hypot(x, z);
            if (r > 23.5 || worn(x, z) > -1.5 || inView(x, z, wide(kind) * size * 0.8)) { continue; }
            if (out.some((t) => Math.hypot(t.x - x, t.z - z) < (wide(t.kind) * t.size + wide(kind) * size) * 0.92)) { continue; }
            out.push({ x, z, size, turn: between(c, 0, TAU), kind, leaves: pick(c, sort.leaves) });
            return;
        }
    };
    // Two frame the view, one stands at the far end of the path, and the rest fill the round.
    plant(-16, -8, -13, -3); plant(8, 17, -14, -3);
    plant(-7, 7, -23, -16);
    const places = [[-20, -12, -2, 9], [12, 20, -2, 9], [-14, -4, -22, -14], [4, 15, -22, -14], [-16, -8, 11, 20], [8, 16, 11, 20], [-22, -14, -16, -4], [14, 22, -16, -4]];
    for (const p of places) { if (c() < 0.72) { plant(p[0], p[1], p[2], p[3]); } }
    // Where the bare ground left too little room, look anywhere.
    for (let tries = 0; out.length < 6 && tries < 12; tries++) { plant(-22, 22, -22, 20); }
    return out;
}

export type Stone = { x: number; z: number; r: number; h: number; turn: number; kind: number; shape: number };
/** Boulders: `made` are the sizes that the six baked shapes have. A few stand in pairs. */
export function planRocks(made: { r: number; h: number }[], trees: Tree[]): Stone[] {
    const c = sequence(4), out: Stone[] = [], many = whole(c, 5, 9), order = made.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = whole(c, 0, i); [order[i], order[j]] = [order[j], order[i]]; }
    for (let tries = 0; out.length < many && tries < 900; tries++) {
        const shape = order[out.length % order.length], k = between(c, 0.75, 1.2), r = made[shape].r * k, h = made[shape].h * k * between(c, 0.85, 1.15);
        const by = out.length > 0 && c() < 0.35 ? out[out.length - 1] : undefined, a = between(c, 0, TAU), far = by === undefined ? between(c, 8.5, 22) : by.r + r * between(c, 0.75, 1.1);
        const x = (by?.x ?? 0) + Math.cos(a) * far, z = (by?.z ?? 0) + Math.sin(a) * far;
        if (Math.hypot(x, z) > 23 || worn(x, z) > -r * 0.55 || inView(x, z, r)) { continue; }
        if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < r + 1.3 * t.size) || out.some((o) => o !== by && Math.hypot(o.x - x, o.z - z) < o.r + r + 1.5)) { continue; }
        out.push({ x, z, r, h, turn: between(c, 0, TAU), kind: 0, shape });
    }
    return out;
}
/** Outcrops where the ground starts to climb and on the hills: way round in degrees, distance, size. */
export function planOutcrops(): number[][] {
    const c = sequence(5), out: number[][] = [], first = between(c, 0, 360), near = whole(c, 6, 9), far = whole(c, 3, 6);
    const put = (way: number, r: number, size: number): void => { const a = way / 180 * Math.PI; if (worn(Math.cos(a) * r, Math.sin(a) * r) < -size) { out.push([way, r, size]); } };
    for (let i = 0; i < near; i++) { put(first + (i + between(c, -0.3, 0.3)) / near * 360, between(c, 28.6, 30.2), between(c, 2.0, 3.1)); }
    for (let i = 0; i < far; i++) { put(first + 20 + (i + between(c, -0.35, 0.35)) / far * 360, between(c, 40, 54), between(c, 3.2, 4.3)); }
    return out;
}

export type Grove = { x: number; z: number; wide: number; trees: string };
/** Groves on the hills. trees.ts keeps them out of the valley of the path. */
export function planGroves(): Grove[] {
    const c = sequence(6), out: Grove[] = [], many = whole(c, 19, 25);
    for (let tries = 0; out.length < many && tries < 900; tries++) {
        const a = between(c, 0, TAU), r = 36 + 74 * Math.pow(c(), 1.25), wide = 5 + (r - 36) * 0.085, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (Math.abs(x - pathX(z)) < wide * 0.7 + (z < 0 ? 11 : 6) || out.some((g) => Math.hypot(g.x - x, g.z - z) < (g.wide + wide) * 0.95)) { continue; }
        // A grove is mostly of one sort, with a few others among it.
        const kin = pick(c, [...mood.hills]), n = whole(c, 4, 6) + (r > 60 ? 2 : 0);
        out.push({ x, z, wide, trees: Array.from({ length: n }, () => c() < 0.5 ? kin : pick(c, [...mood.hills])).join("") });
    }
    return out;
}
export type Single = { x: number; z: number; size: number; sort: string };
/** A few small trees far up the valley, in twos, where the first view ends. */
export function planSingles(): Single[] {
    const c = sequence(7), out: Single[] = [];
    for (let i = whole(c, 2, 4); i > 0; i--) {
        const z = between(c, -68, -46), way = either(c), sort = pick(c, ["G", "P", "P", "B", "L"]);
        for (const more of [0, 1]) { const y = z - more * between(c, 3, 5); out.push({ x: pathX(y) + way * between(c, 8, 17), z: y, size: between(c, 0.6, 1.0), sort }); }
    }
    return out.filter((t, i) => !out.some((o, k) => k < i && Math.hypot(o.x - t.x, o.z - t.z) < 3));
}

/** Drifts of flowers: x, z, two radii, turn, flowers, mix. Most lie along the edge of the bare ground, thickest near the first view. */
export function planDrifts(trees: Tree[], rocks: Stone[]): number[][] {
    const c = sequence(8), out: number[][] = [];
    const put = (count: number, near: boolean): void => {
        for (let n = 0, tries = 0; n < count && tries < 1500; tries++) {
            const x = near ? between(c, -11, 11) : between(c, -21, 21), z = near ? between(c, 3, 15.5) : between(c, -25, 18), soil = worn(x, z), r = between(c, 0.8, 1.9);
            if (soil > -0.8 || soil < (near ? -4.5 : -6) || Math.hypot(x, z) > 25 || Math.hypot(x - EYE.x, z - EYE.z) < 3) { continue; }
            if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.2) || rocks.some((t) => Math.hypot(t.x - x, t.z - z) < t.r) || out.some((d) => Math.hypot(d[0] - x, d[1] - z) < (d[2] + r) * 0.72)) { continue; }
            const spikes = c() < 0.14;
            out.push(spikes ? [x, z, 0.7, 0.6, 0, whole(c, 7, 10), 4] : [x, z, r, r * between(c, 0.6, 1.1), between(c, -0.6, 0.6), Math.round(between(c, near ? 90 : 60, near ? 210 : 125)), pick(c, mood.mixes)]);
            n += 1;
        }
    };
    put(14, true); put(20, false);
    return out;
}
/** Where butterflies call: a spot, the radius of the round, colours (0 to 4). */
export function planVisits(drifts: number[][]): number[][] {
    const c = sequence(9);
    return drifts.filter((d) => d[6] !== 4 && Math.hypot(d[0], d[1]) < 22).slice(0, 17).map((d) => [d[0], d[1], between(c, 0.9, 1.3), whole(c, 0, 4)]);
}

/* ---------- the far country ---------- */
const far = sequence(10);
/** Which of the endless ranges of hills these are. */
export const RANGE = original ? 0 : 16 * whole(far, 1, 40);
/** Mesas: way round in degrees, distance, breadth, height, seed, the side they step down on. The first has the waterfall. */
export const MESAS: number[][] = original ? [
    // Ahead: the grand one stands right of the path, a pale pair far down the valley, another to the left behind the cloud's foot.
    [13.5, 292, 36, 74, 100, 1], [-4.5, 352, 20, 38, 110, -1], [-41, 318, 32, 66, 120, 1], [47, 326, 26, 50, 130, -1],
    // To the right.
    [81, 296, 32, 60, 140, 1], [108, 340, 44, 74, 150, -1],
    // Behind, a gate over the path.
    [164, 304, 30, 66, 160, -1], [196, 341, 32, 74, 170, 1],
    // To the left, under the sun.
    [-84, 300, 34, 66, 180, -1], [-112, 346, 28, 48, 190, 1], [-141, 322, 32, 58, 200, 1],
] : ((): number[][] => {
    const way = either(far), first = way * between(far, 10, 20), ids = 1000 * whole(far, 1, 90);
    const out = [[first, between(far, 286, 298), between(far, 31, 40), between(far, 66, 84), ids, way], [first - way * between(far, 17, 22), 352, between(far, 17, 24), between(far, 34, 46), ids + 10, -way]];
    for (let az = 45 + between(far, -6, 6), i = 2; az < 322; az += between(far, 24, 42), i++) {
        out.push([first + az, i % 2 === 0 ? between(far, 294, 322) : between(far, 326, 348), between(far, 25, 44), between(far, 46, 78), ids + i * 10, either(far)]);
    }
    return out;
})();
/** Way round to the cleft between the two highest blocks of the first mesa, where the water comes over the edge. */
export const FALL = ((): number => { const [az, r, wide, , , side] = MESAS[0]; return original ? 11.7 : az - 0.255 * side * wide / r * 180 / Math.PI; })();
/** How far the painted clouds are turned, in radians. Not far, or their bright side would look away from the sun. */
export const CLOUDS = original ? 0 : between(far, -0.75, 0.75);
