// Where the depot's stores, stones and planting stand (its buildings are laid
// out in src/camp-life.ts, which every battle's code carries; this comes with
// the camp's own models). All of it keeps clear of the lessons, the roads and
// the marks of Basic training: camp-grounds.test.ts.
import { campLayout, ground } from "./camp-life";
import type { Vec } from "./engine/vec";
import { grainOf } from "./joinery";
import type { MapDefinition } from "./map";
import { houseArea } from "./shoot-house-map";

export const campField = {
  guns: [-52, -60, -68].map((z) => ({ x: 76, z, yaw: -Math.PI / 2 })),
  pioneers: { x: -72, z: -76 },
  wire: [
    { x: 4, z: -22, w: 13, d: 2.4 },
    { x: 17, z: -25, w: 10.4, d: 2.4 },
    { x: -80, z: -22, w: 10.4, d: 2.4 },
  ],
  pitch: { x: 44.5, z: 43, w: 21, d: 14.5 },
  butts: { x0: -12, x1: 12, sleepers: 31.9, numbers: 30, lanes: [-9, -5.4, -1.8, 1.8, 5.4, 9] },
  // An arm's yaw is where it points: 0 to +x, a quarter turn to -z.
  fingers: [
    {
      x: -36,
      z: 86.4,
      arms: [
        { yaw: 0.3, text: "RIFLE RANGE" },
        { yaw: Math.PI + 0.2, text: "MUSTER YARD" },
      ],
    },
    {
      x: 16,
      z: 81.8,
      arms: [
        { yaw: 0.6, text: "GRENADE BAY" },
        { yaw: Math.PI - 0.1, text: "RIFLE RANGE" },
      ],
    },
    {
      x: 67.8,
      z: 40,
      arms: [
        { yaw: -1.3, text: "GRENADE BAY" },
        { yaw: 1.8, text: "BAYONET LANE" },
      ],
    },
    {
      x: -74,
      z: 76,
      arms: [
        { yaw: Math.PI / 2, text: "HUTS" },
        { yaw: -0.4, text: "PARADE SQUARE" },
      ],
    },
    {
      x: 24,
      z: -30.4,
      arms: [
        { yaw: 1.65, text: "SHOOT HOUSE" },
        { yaw: Math.PI, text: "GAS DRILL" },
      ],
    },
  ],
} as const;

export function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

// Whitewashed stones along both edges of the muster road, the hallmark of a
// depot kept by a sergeant-major. Skipped where a side path joins.
export function kerbStones(map: MapDefinition) {
  const streets = map.streets ?? [],
    stones: { x: number; z: number; yaw: number }[] = [];
  const main = streets.reduce(
    (a, b) => (b.width > a.width || (b.width === a.width && b.points.length > a.points.length) ? b : a),
    streets[0],
  );
  if (!main) return stones;
  const others = streets.filter((s) => s !== main && s.width < 5);
  const nearPath = (x: number, z: number) =>
    others.some((s) => s.points.slice(1).some((b, i) => segmentDistance({ x, z }, s.points[i], b) < s.width / 2 + 0.7));
  for (let i = 1; i < main.points.length; i++) {
    const a = main.points[i - 1],
      b = main.points[i],
      length = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / length,
      uz = (b.z - a.z) / length,
      yaw = Math.atan2(-uz, ux);
    for (let t = 1; t < length; t += 2.6)
      for (const s of [-1, 1]) {
        const x = a.x + ux * t - uz * s * (main.width / 2 + 0.35),
          z = a.z + uz * t + ux * s * (main.width / 2 + 0.35);
        if (nearPath(x, z)) continue;
        if (main.points.some((p, k) => k > 0 && k !== i && segmentDistance({ x, z }, main.points[k - 1], p) < main.width / 2)) continue;
        stones.push({ x, z, yaw });
      }
  }
  // The same down the hut street and between the tent rows.
  const { hutStreet, tentRows, tentXs } = campLayout;
  for (let z = hutStreet.z0; z <= hutStreet.z1; z += 2.4)
    for (const s of [-1.5, 1.5]) stones.push({ x: hutStreet.x + s, z, yaw: Math.PI / 2 });
  for (const z of tentRows) for (let x = tentXs[0] - 1; x <= tentXs[tentXs.length - 1] + 1; x += 2) stones.push({ x, z: z - 2.75, yaw: 0 });
  return stones;
}

export type Planting = {
  shape: "crown" | "sparseCrown" | "poplar" | "bush" | "scrub" | "grass" | "fern" | "trunk" | "limbs";
  x: number;
  y: number;
  z: number;
  size: [number, number, number];
  tint: string;
  /** Stands inside the camp, where it throws a shadow worth drawing. */
  near: boolean;
  /** Low growth that a shell clears away. */
  low?: boolean;
};
const greens = ["#5f7040", "#687848", "#566838"],
  hedgeGreens = ["#4f6035", "#58693b", "#485931"];

/** Hedge, elms, poplars and rough grass. */
export function campPlanting(map: MapDefinition): Planting[] {
  const out: Planting[] = [],
    { insetX, insetZ, gate } = campLayout.hedge,
    hx = map.width / 2,
    hz = map.depth / 2;
  let n = 1;
  const put = (shape: Planting["shape"], x: number, z: number, w: number, h: number, d: number, tint: string, near: boolean, low = false) =>
    out.push({ shape, x, y: ground(map, x, z) - 0.05, z, size: [w, h, d], tint, near, low });
  const tree = (x: number, z: number, h: number, near: boolean, poplar = false) => {
    n++;
    put("trunk", x, z, poplar ? 0.7 : h * 0.09, h, poplar ? 0.7 : h * 0.09, "#665746", near);
    if (near) put("limbs", x, z, h, h, h, "#62513f", near);
    if (poplar) put("poplar", x, z, h * 0.8, h, h * 0.8, "#5c6d3c", near);
    else put(grainOf(n) > 0.8 ? "sparseCrown" : "crown", x, z, h * 1.1, h, h * 1.1, greens[n % 3], near);
  };
  // The quickset hedge round the depot, clipped by nobody lately.
  const hedge = (x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0),
      count = Math.round(length / 2.1),
      along = x0 !== x1;
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        r = grainOf(n++),
        h = 2.9 + r * 0.9;
      put("bush", x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, along ? 3.7 : 2.9, h, along ? 2.9 : 3.7, hedgeGreens[n % 3], true);
    }
  };
  hedge(-insetX, -insetZ, insetX, -insetZ);
  hedge(-insetX, insetZ, gate.x - gate.half - 1.6, insetZ);
  hedge(gate.x + gate.half + 1.6, insetZ, insetX, insetZ);
  hedge(-insetX, -insetZ, -insetX, insetZ);
  hedge(insetX, -insetZ, insetX, insetZ);
  // Elms standing over it, in clumps, with gaps that show the fields.
  const row = (from: number, to: number, place: (along: number, out: number) => [number, number]) => {
    for (let u = from; u < to; u += 8 + grainOf(n * 7) * 11) {
      const [x, z] = place(u, 6 + grainOf(n * 3) * 13);
      if (Math.abs(x - gate.x) < 8 && z > 0) continue;
      tree(x, z, 10 + grainOf(n * 5) * 7, false);
    }
  };
  row(-hx - 8, hx + 8, (u, o) => [u, hz + o]);
  row(-hx - 8, hx + 8, (u, o) => [u, -hz - o]);
  row(-hz, hz, (u, o) => [-hx - o, u]);
  row(-hz, hz, (u, o) => [hx + o, u]);
  for (let z = hz + 12; z < 200; z += 11) for (const s of [-1, 1]) tree(gate.x + s * 5.4, z, 14 + grainOf(n) * 4, false, true);
  // Shade inside the camp.
  for (const [x, z, h] of campShade) tree(x, z, h, true);
  // Rough grass that the mowers leave: along the hedge, round the banks and the buildings' feet.
  const tuft = (x: number, z: number) => {
    const r = grainOf(n++);
    put("grass", x, z, 0.7 + r * 0.4, 0.2 + r * 0.16, 0.7 + r * 0.4, ["#767b4a", "#68733f", "#817e4e"][n % 3], true, true);
  };
  for (let u = -86; u <= 86; u += 4.3) {
    tuft(u + grainOf(n) * 3, -insetZ + 2.4 + grainOf(n + 9) * 2);
    if (Math.abs(u - gate.x) > 24) tuft(u + grainOf(n) * 2, insetZ - 2.4);
  }
  for (let z = -98; z <= 98; z += 4.6) {
    tuft(insetX - 2.2 - grainOf(n) * 2.5, z + grainOf(n + 5) * 3);
    if (z < -30) tuft(-insetX + 2.2 + grainOf(n) * 2.5, z);
  }
  for (const [x0, x1, z] of [
    [-25, -13.5, 0],
    [13.5, 25, 0],
  ])
    for (let k = 0; k < 14; k++) tuft(x0 + grainOf(n * 3) * (x1 - x0), z + 30 + grainOf(n * 11) * 38);
  for (let k = 0; k < 16; k++) tuft(-10 + grainOf(n * 3) * 34, -19 - grainOf(n * 7) * 8);
  for (let k = 0; k < 14; k++) tuft(62 + grainOf(n * 3) * 22, -40 - grainOf(n * 7) * 34);
  for (let k = 0; k < 12; k++) tuft(-86 + grainOf(n * 3) * 26, -64 - grainOf(n * 7) * 26);
  // Nettles and brambles that hide the back of the shoot house and the stores.
  for (let k = 0; k < 10; k++) {
    const x = houseArea.x0 + 2 + k * 4.4;
    put("fern", x, -79.6 - grainOf(k) * 1.4, 1.8, 0.9, 1.6, "#66763d", true, true);
  }
  return out;
}
/** Trees inside the hedge: x, z, height. */
export const campShade: readonly [number, number, number][] = [
  [66, -80, 11],
  [73, -84, 13],
  [82, -78, 12],
  [84, -38, 11],
  [82, 64, 10],
  [84, 74, 12],
  [60, 85, 11],
  [27, 91, 10],
  [-5, 99, 11],
  [-40, 100, 10],
  [-84, -34, 12],
  [-78, -48, 10],
  [-85, -58, 13],
  [-52, -84, 11],
  [-44, -88, 12],
  [48, -84, 12],
  [57, -88, 10],
];
