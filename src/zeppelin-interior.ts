// Inside the Zeppelin's hull (polish of the Zeppelin map, part 2): what the
// crew of a naval airship lived among. Gas cells of goldbeater's skin bulging
// between the frames and held back by netting, the keel's triangulated
// duralumin girders, fuel and water lines along the keel, bombs slung in the
// bay above its open doors. Pure data for the renderer: nothing here
// collides, every piece stays out of the walkways' head room, and the bow
// half is the stern half turned about the bomb bay, like the decks.
import type { BackdropBox } from "./backdrop";
import { zeppelinLevels } from "./zeppelin-map";

export type ColouredMesh = { positions: number[]; normals: number[]; colors: number[]; indices: number[] };
const { keel, gallery, top } = zeppelinLevels;
const deckUnderside = top - 0.2;

export const interiorTints = {
  cell: "#d7c49c",
  cellShade: "#6e5c40",
  netting: "#3e3428",
  cord: "#5a4a36",
  girder: "#a3a89f",
  pipe: "#8a7650",
  bomb: "#3f4640",
  bombBand: "#9c8a4a",
  rack: "#3b3f3c",
  door: "#2a2c2d",
};

// A gas cell bulging out of a wall into the space before it: a cushion over
// a rectangle of the wall, `bulge` deep at its centre, falling to nothing at
// its edges. `facing` is the wall's outward normal into the room (+z or -z).
export function cushion(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  facing: 1 | -1,
  bulge: number,
  out: ColouredMesh,
  hex = interiorTints.cell,
  shade = interiorTints.cellShade,
) {
  // The cords of the net cross the skin in diamonds, along the diagonals of
  // this grid: the skin swells between them and is drawn in where they meet.
  const n = 2 * Math.max(3, Math.round((x1 - x0) / 0.58)),
    m = 2 * Math.max(3, Math.round((y1 - y0) / 0.58)),
    base = out.positions.length / 3,
    light = linear(hex),
    dark = linear(shade),
    cord = linear(interiorTints.cord);
  const depth = (u: number, v: number) => bulge * Math.sin(Math.PI * u) ** 0.7 * Math.sin(Math.PI * v) ** 0.7;
  const knot = (i: number, j: number) => (i + j) % 2 === 0;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const u = i / n,
        v = j / m,
        x = x0 + (x1 - x0) * u,
        y = y0 + (y1 - y0) * v,
        inside = i > 0 && j > 0 && i < n && j < m;
      out.positions.push(x, y, z + facing * (depth(u, v) - (inside && knot(i, j) ? Math.min(0.03, bulge * 0.12) : 0)));
      // Normal from the bulge's slope.
      const e = 1e-3,
        du = (depth(Math.min(1, u + e), v) - depth(Math.max(0, u - e), v)) / (2 * e * (x1 - x0));
      const dv = (depth(u, Math.min(1, v + e)) - depth(u, Math.max(0, v - e))) / (2 * e * (y1 - y0));
      const nx = -du,
        ny = -dv,
        l = Math.hypot(nx, ny, 1);
      out.normals.push(nx / l, ny / l, facing / l);
      // Folds of the skin darken toward the frames, and into every knot of the net.
      const t = Math.pow(Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0.6) * (knot(i, j) ? 0.72 : 1);
      out.colors.push(dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t, dark[2] + (light[2] - dark[2]) * t, 1);
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j,
        b = a + m + 1,
        level = knot(i, j),
        // Split along the cord.
        faces = level ? [a, b, b + 1, a, b + 1, a + 1] : [a, b, a + 1, a + 1, b, b + 1];
      for (let k = 0; k < 6; k += 3) out.indices.push(faces[k], faces[k + (facing > 0 ? 1 : 2)], faces[k + (facing > 0 ? 2 : 1)]);
      // The cord itself, just proud of the skin.
      const from = level ? a : a + 1,
        to = level ? b + 1 : b,
        first = out.positions.length / 3,
        dx = out.positions[to * 3] - out.positions[from * 3],
        dy = out.positions[to * 3 + 1] - out.positions[from * 3 + 1],
        l = Math.hypot(dx, dy) / 0.006;
      for (const [at, side] of [
        [from, -1],
        [from, 1],
        [to, 1],
        [to, -1],
      ]) {
        out.positions.push(
          out.positions[at * 3] - (dy / l) * side,
          out.positions[at * 3 + 1] + (dx / l) * side,
          out.positions[at * 3 + 2] + facing * 0.006,
        );
        out.normals.push(out.normals[at * 3], out.normals[at * 3 + 1], out.normals[at * 3 + 2]);
        out.colors.push(...cord, 1);
      }
      const flip = dx * facing > 0;
      out.indices.push(first, first + (flip ? 3 : 1), first + 2, first, first + 2, first + (flip ? 1 : 3));
    }
}

// A body of revolution about the x axis: radius profile r(t), t 0..1 along x0..x1.
export function lathe(
  x0: number,
  x1: number,
  y: number,
  z: number,
  profile: (t: number) => number,
  hex: string,
  out: ColouredMesh,
  segments = 10,
  rings = 8,
) {
  const base = out.positions.length / 3,
    c = linear(hex);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings,
      x = x0 + (x1 - x0) * t,
      r = profile(t);
    const slope = (profile(Math.min(1, t + 0.01)) - profile(Math.max(0, t - 0.01))) / (0.02 * (x1 - x0));
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * Math.PI * 2,
        cy = Math.cos(a),
        sz = Math.sin(a),
        l = Math.hypot(slope, 1);
      out.positions.push(x, y + r * cy, z + r * sz);
      out.normals.push(-slope / l, cy / l, sz / l);
      out.colors.push(c[0], c[1], c[2], 1);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < segments; j++) {
      const a = base + i * (segments + 1) + j,
        b = a + segments + 1;
      out.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
}

function linear(hex: string) {
  return [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
}

// The stern half's walls where gas cells show, as [x0, x1, y0, y1, z, facing]:
// the keel corridor's walls behind its girders, the gallery's walls between
// its frames, and the upper walls of the engine station and bomb bay.
type Wall = [number, number, number, number, number, 1 | -1];
const keelBays: [number, number][] = [
  [-48.75, -36],
  [-24, -10.5],
];
const galleryBays: [number, number][] = [
  [-49, -36],
  [-24, -10],
];
// The bay tower climbs from the gallery bridge against the bay's -z wall here.
const inBayTower = (x: number, z: number) => x < -2 && x > -10.5 && z < -1.8;
// The gun platform's tower opens off the gallery's -z wall here.
const gunDoor = (x0: number, x1: number, z: number) => z < 0 && x0 < -20.8 && x1 > -23.2;
export function cellWalls(): Wall[] {
  const walls: Wall[] = [];
  const bays = (spans: [number, number][], step: number, y0: number, y1: number, z: number, bulge: number) => {
    for (const [a, b] of spans)
      for (let x = a; x < b - 0.5; x += step) {
        const x0 = x + 0.08,
          x1 = Math.min(b, x + step) - 0.08;
        for (const zz of [z, -z]) if (!(zz === -1.5 && gunDoor(x0, x1, zz))) walls.push([x0, x1, y0, y1, zz, zz > 0 ? -1 : 1]);
      }
    void bulge;
  };
  bays(keelBays, 2.5, keel + 0.35, keel + 2.7, 2, 0.12);
  bays(galleryBays, 5, gallery + 0.25, deckUnderside - 0.25, 1.5, 0.22);
  // Engine station (x -36..-24, z +-4.5) and bomb bay (x -10..0, z +-5),
  // above the gallery bridge, between frames every 4 m or so.
  for (const [a, b, z] of [
    [-36, -24, 4.5],
    [-10, 0, 5],
  ] as const)
    for (let x = a; x < b - 0.5; x += (b - a) / 3) {
      const x1 = x + (b - a) / 3;
      walls.push([x + 0.1, x1 - 0.1, gallery + 2.6, 9.5, z, -1]);
      if (!inBayTower(x, -z) && !inBayTower(x1 - 0.2, -z)) walls.push([x + 0.1, x1 - 0.1, gallery + 2.6, 9.5, -z, 1]);
    }
  return walls;
}
export const cellBulge = (w: Wall) => (Math.abs(w[4]) === 2 ? 0.2 : Math.abs(w[4]) === 1.5 ? 0.34 : 0.55);

// A duralumin girder as Zeppelin's works stamped them: a thin angle at each
// corner and lacing in a zigzag between, so that it is mostly air. It runs
// `long` from its middle foot (x, y, z) up, along the ship or across her.
export interface GirderPlace {
  x: number;
  y: number;
  z: number;
  long: number;
  run: "up" | "along" | "across";
  size: number;
}
function girder(out: BackdropBox[], { x, y, z, long, run, size }: GirderPlace) {
  const g = interiorTints.girder,
    lace = "#8b9189",
    angle = size * 0.2,
    s = (size - angle) / 2,
    n = Math.max(2, Math.round(long / (size * 2.3))),
    step = long / n,
    slant = Math.hypot(step, 2 * s),
    lean = Math.atan2(2 * s, step),
    t = 0.011;
  for (const a of [-s, s])
    for (const b of [-s, s])
      out.push(
        run === "up"
          ? { x: x + a, y, z: z + b, w: angle, h: long, d: angle, color: g }
          : run === "along"
            ? { x, y: y + a - angle / 2, z: z + b, w: long, h: angle, d: angle, color: g }
            : { x: x + b, y: y + a - angle / 2, z, w: angle, h: angle, d: long, color: g },
      );
  for (let k = 0; k < n; k++) {
    const turn = k % 2 ? -1 : 1,
      from = k * step;
    // The side toward the wall is never seen, so it has no lacing.
    if (run === "up")
      out.push({ x: x - turn * s, y: y + from, z: z - Math.sign(z) * s, w: t, h: slant, d: t, lean: -turn * lean, color: lace });
    for (const side of run === "along" ? [-Math.sign(z) * s] : [-s, s]) {
      if (run === "up") {
        out.push({ x: x + side, y: y + from, z: z + turn * s, w: t, h: slant, d: t, yaw: Math.PI / 2, lean: -turn * lean, color: lace });
        continue;
      }
      // Leaned right over about the foot, a lace runs along the ship; turned a quarter, across her.
      const over = -Math.PI / 2 + turn * lean,
        start = from - long / 2;
      out.push(
        run === "along"
          ? { x: x + start, y: y - turn * s, z: z + side, w: t, h: slant, d: t, lean: over, color: lace }
          : { x: x + side, y: y - turn * s, z: z - start, w: t, h: slant, d: t, yaw: Math.PI / 2, lean: over, color: lace },
      );
    }
  }
}

/** The rings' frames (stern half): a girder up each keel wall and one across
 * every 2.5 m; in the gallery one up each gas-cell wall every 5 m, with
 * stringers along them. */
export function ringFrames(): GirderPlace[] {
  const out: GirderPlace[] = [],
    put = (x: number, y: number, z: number, long: number, run: GirderPlace["run"], size: number) => out.push({ x, y, z, long, run, size });
  const open = (x: number) => Math.abs(x) < 10.5 || Math.abs(Math.abs(x) - 30) < 6.5 || Math.abs(x) > 48.8;
  for (let x = -48.75; x < 0; x += 2.5) {
    if (open(x)) continue;
    for (const z of [-1.93, 1.93]) put(x, keel, z, 2.8, "up", 0.13);
    put(x, keel + 2.72, 0, 3.8, "across", 0.13);
  }
  for (let x = -50; x < 0; x += 5) {
    if (open(x) && Math.abs(x) <= 48.8) continue;
    for (const z of [-1.43, 1.43]) put(x, gallery, z, 12.5 - gallery, "up", 0.13);
    put(x, 9.3, 0, 2.8, "across", 0.13);
  }
  for (const [x0, x1] of [
    [-51, -36],
    [-24, -10],
  ])
    for (const y of [7.2, 9.6, 11.6]) for (const z of [-1.43, 1.43]) put((x0 + x1) / 2, y, z, x1 - x0, "along", 0.09);
  return out;
}
/** The girders along the keel's walls under its ceiling, a length for every panel. */
export const keelStringers = (y = keel + 2.6): GirderPlace[] =>
  keelBays.flatMap(([a, b]) => {
    const out: GirderPlace[] = [];
    for (let x = a; x < b - 0.5; x += 2.5) {
      const run = Math.min(2.5, b - x);
      for (const z of [-1.92, 1.92]) out.push({ x: x + run / 2, y, z, long: run, run: "along", size: 0.07 });
    }
    return out;
  });

// Girders, netting, pipes, bomb racks and doors as boxes (stern half). Not
// `framed` leaves out what src/airship-models.ts has from Blender: girders and racks.
export function interiorBoxes(framed = true): BackdropBox[] {
  const out: BackdropBox[] = [],
    g = interiorTints.girder;
  for (const place of framed ? [...ringFrames(), ...keelStringers(keel + 1.05), ...keelStringers()] : []) girder(out, place);
  // The keel's triangulated girders: a diagonal across every 2.5 m panel of
  // each wall, alternating, so the walls read as Warren trusses.
  for (const [a, b] of framed ? keelBays : [])
    for (let x = a, k = 0; x < b - 0.5; x += 2.5, k++) {
      const run = Math.min(2.5, b - x),
        rise = 2.55,
        length = Math.hypot(run, rise),
        lean = Math.atan2(run, rise);
      for (const z of [-1.93, 1.93]) {
        const up = (k + (z > 0 ? 1 : 0)) % 2 === 0;
        // Two flat bars a hand apart.
        for (const off of [-0.035, 0.035])
          out.push({ x: (up ? x : x + run) + off, y: keel + 0.12, z, w: 0.018, h: length, d: 0.03, lean: up ? -lean : lean, color: g });
      }
    }
  // Fuel and water lines along the keel, under its ceiling.
  for (const [a, b] of [
    [-48.75, -36],
    [-24, -10],
  ])
    for (const [z, y, t] of [
      [1.6, keel + 2.48, interiorTints.pipe],
      [1.45, keel + 2.4, "#6d726b"],
      [-1.6, keel + 2.48, interiorTints.pipe],
    ] as const)
      out.push({ x: (a + b) / 2, y, z, w: b - a, h: 0.07, d: 0.07, color: t });
  // Netting over the gallery's gas cells: two wires along each wall.
  for (const [a, b] of galleryBays)
    for (const z of [-1.38, 1.38])
      for (const y of [gallery + 2.2, gallery + 4.6, gallery + 6.6])
        for (const [x0, x1] of z < 0 && gunDoor(a, b, z)
          ? [
              [a, -23.2],
              [-20.8, b],
            ]
          : [[a, b]])
          out.push({ x: (x0 + x1) / 2, y, z, w: x1 - x0, h: 0.025, d: 0.025, color: interiorTints.netting });
  // Bomb racks: a beam along the bay's -z wall above head height, its bombs
  // slung from it (drawn by bombs()), and a second beam for the carriers.
  if (framed) out.push({ x: -5.5, y: keel + 3.42, z: -4.62, w: 8.4, h: 0.12, d: 0.16, color: interiorTints.rack });
  for (let x = -9.2; framed && x <= -1.8; x += 1.85)
    out.push({ x, y: keel + 3.1, z: -4.62, w: 0.06, h: 0.32, d: 0.06, color: interiorTints.rack });
  // The bomb doors hang open under the floor, each leaf hinged at its outer
  // edge and swung down and out.
  for (const [z0, z1] of [
    [1.7, 3.4],
    [-3.4, -1.7],
  ] as const) {
    const outer = Math.abs(z1) > Math.abs(z0) ? z1 : z0,
      side = Math.sign(outer);
    out.push({
      x: -0.7,
      y: keel - 1.75,
      z: outer + side * 0.25,
      w: 0.04,
      h: 1.7,
      d: 1.36,
      yaw: Math.PI / 2,
      lean: side * 0.28,
      color: interiorTints.door,
    });
  }
  return out;
}

// The bombs: 100 kg and 300 kg drop bombs, finned, hanging nose forward
// under the rack (stern half).
export const bombPlaces = Array.from({ length: 5 }, (_, i) => {
  const heavy = i % 2 === 0;
  return { x: -9.2 + i * 1.85, y: keel + 3.0 - (heavy ? 0.2 : 0.15), z: -4.62, heavy };
});
export function bomb(out: ColouredMesh, { x, y, z, heavy }: (typeof bombPlaces)[number]) {
  const r = heavy ? 0.2 : 0.15,
    length = heavy ? 1.5 : 1.15;
  lathe(
    x - length / 2,
    x + length / 2,
    y,
    z,
    (t) => r * Math.sin(Math.PI * Math.min(1, t * 1.6)) ** 0.5 * (t > 0.7 ? 1 - (t - 0.7) * 1.6 : 1),
    interiorTints.bomb,
    out,
  );
  lathe(x - length * 0.05, x + length * 0.05, y, z, () => r * 1.03, interiorTints.bombBand, out, 10, 1);
}

/** Every piece of the interior for both halves: boxes and the curved mesh. `racked` false leaves the bombs out of it, `framed` false the girders and racks. */
export function zeppelinInterior(racked = true, framed = true) {
  const turn = (b: BackdropBox): BackdropBox => ({ ...b, x: -b.x, z: -b.z, yaw: (b.yaw ?? 0) + Math.PI });
  const half = interiorBoxes(framed),
    boxes = [...half, ...half.map(turn)];
  const curved: ColouredMesh = { positions: [], normals: [], colors: [], indices: [] };
  for (const w of cellWalls()) cushion(w[0], w[1], w[2], w[3], w[4], w[5], cellBulge(w), curved);
  if (racked) for (const at of bombPlaces) bomb(curved, at);
  // The bow half: every vertex turned 180 degrees about the vertical axis.
  const n = curved.positions.length / 3,
    count = curved.indices.length;
  for (let i = 0; i < n; i++) {
    curved.positions.push(-curved.positions[i * 3], curved.positions[i * 3 + 1], -curved.positions[i * 3 + 2]);
    curved.normals.push(-curved.normals[i * 3], curved.normals[i * 3 + 1], -curved.normals[i * 3 + 2]);
    curved.colors.push(curved.colors[i * 4], curved.colors[i * 4 + 1], curved.colors[i * 4 + 2], 1);
  }
  for (let i = 0; i < count; i++) curved.indices.push(curved.indices[i] + n);
  return { boxes, curved };
}
