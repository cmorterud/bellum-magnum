// Where things are in Lights Out: the ground of Ypres at night
// (src/night-map.ts), given on the plan. Heights come from the ground itself.
import type { Vec } from "../engine/vec";
import { groundHeight, type Box, type MapDefinition, type WireSegment } from "../map";
import { buildTrenchBanks } from "../trench-banks";
import type { Post } from "./types";

const west = -Math.PI / 2,
  east = Math.PI / 2,
  north = 0,
  south = Math.PI;
export type Spot = { x: number; z: number; yaw?: number };

/** The British front trench, behind the lane through our own wire: out from here, and home to here. */
export const jumpOff = { x: -45, z: -1 };
export const starts: Spot[] = [-1, 1, -3, 3].map((z) => ({ x: jumpOff.x, z, yaw: east }));
export const phoneLine = { x: 61.7, z: 4.6 };
/** The map table in the headquarters dugout. */
export const dugout = { x: 86.2, z: -27.2 };
/** The gas gong in the support trench, by its fire: whoever reaches it wakes them all. */
export const gong = { x: 61.2, z: -4.5 };

/**
 * The shell store: a bay off the front trench for each of its two stacks, where a man stands to light the
 * fuse of it, and the middle of the crater it leaves (MapDefinition.mine).
 */
export const store = { x: 48.5, z: -35 };
export const stacks = [
  { bay: { x0: 47, x1: 51, z0: -41, z1: -39 }, fuse: { x: 48.4, z: -40 } },
  { bay: { x0: 48, x1: 51, z0: -31, z1: -29 }, fuse: { x: 48.4, z: -30 } },
];
/** Where men stand who come to look at the crater. */
export const gapers: Spot[] = [
  { x: 45, z: -11 },
  { x: 53, z: -9 },
  { x: 58, z: -14 },
  { x: 61, z: -18 },
  { x: 45.5, z: -5 },
  { x: 53, z: -5 },
  { x: 65, z: -19 },
  { x: 61, z: -10 },
  { x: 49, z: -6.5 },
];

/** Guards who are always there: over the wire, at the dugout and by the telephone. */
export const setBeats: Spot[][] = [
  [
    { x: 39, z: -5, yaw: west },
    { x: 39, z: 9, yaw: west },
  ],
  [{ x: 68.6, z: -24, yaw: west }],
  [
    { x: 61, z: 7, yaw: north },
    { x: 61, z: 14, yaw: south },
  ],
];
/** The rest are drawn afresh for each raid from these. */
export const spareBeats: Spot[][] = [
  // Up top behind their wire.
  [
    { x: 40, z: -13, yaw: west },
    { x: 41, z: -27, yaw: west },
  ],
  [
    { x: 47, z: 21, yaw: west },
    { x: 47, z: 30, yaw: west },
  ],
  [
    { x: 40, z: -41, yaw: west },
    { x: 40, z: -33, yaw: west },
  ],
  // The front trench.
  [
    { x: 45, z: -10, yaw: west },
    { x: 47, z: -26, yaw: west },
  ],
  [
    { x: 45, z: 4, yaw: west },
    { x: 53, z: 24, yaw: west },
  ],
  [
    { x: 45, z: 13, yaw: west },
    { x: 45, z: -2, yaw: west },
  ],
  // Between the two trenches, up top and down in the ways through.
  [
    { x: 49, z: 4, yaw: west },
    { x: 49, z: 14, yaw: west },
  ],
  [{ x: 50, z: -6, yaw: west }],
  [
    { x: 53, z: -12, yaw: south },
    { x: 53, z: 1, yaw: north },
  ],
  [{ x: 56, z: -14, yaw: west }],
  [
    { x: 51, z: -38, yaw: west },
    { x: 51, z: -31, yaw: west },
  ],
  [
    { x: 54, z: -39, yaw: west },
    { x: 63, z: -38, yaw: south },
  ],
  // The support trench and the ground behind it.
  [
    { x: 61, z: -17, yaw: south },
    { x: 61, z: -1, yaw: north },
  ],
  [
    { x: 62, z: 18, yaw: north },
    { x: 69, z: 27, yaw: west },
  ],
  [
    { x: 67, z: 5, yaw: west },
    { x: 67, z: 13, yaw: west },
  ],
];

/** The round the patrol goes in front of the wire, from the one gate in it and back. */
export const patrolRound: Spot[] = [
  { x: 40, z: 41, yaw: west },
  { x: 31, z: 38, yaw: west },
  { x: 25, z: 20, yaw: west },
  { x: 27, z: 5, yaw: west },
  { x: 24, z: -12, yaw: west },
  { x: 28, z: -30, yaw: west },
  { x: 24, z: -12, yaw: west },
  { x: 27, z: 5, yaw: west },
  { x: 25, z: 20, yaw: west },
  { x: 31, z: 38, yaw: west },
];
/** Where help comes from once they are found. */
export const doors: Spot[] = [
  { x: 63, z: -46 },
  { x: 65, z: 45 },
  { x: 78, z: -24 },
  { x: 69, z: 31 },
  { x: 47, z: 46 },
  { x: 45, z: -47 },
];

/**
 * Two old drains run under the wire, near the ends of the line: a sandbag block stands across a gap in it, too
 * high to climb, and a man flat on his belly gets under. `floor` is the bottom of the drain.
 */
export const drains = [
  { x: 36.5, z: -37, w: 3, d: 4, floor: 1.5, from: 33, to: 43 },
  { x: 40.5, z: 34, w: 3, d: 4, floor: 1.7, from: 37, to: 44 },
];
export const drainRules = { high: 0.74, wide: 1, block: 1.75 };
/** Where a guard stands who watches one of them. */
export const drainBeats: Spot[][] = [[{ x: 41.4, z: -35.6, yaw: west }], [{ x: 46.4, z: 33.6, yaw: west }]];

/**
 * The German wire without its gaps, but for the patrol's gate at the south
 * end: a raid cuts its own way in. The last few join the belts where the line
 * steps back, and nothing stood across the step.
 */
export const closedWire = (belts: readonly WireSegment[]): WireSegment[] => [
  // One belt stands aside for the drain at the south end.
  ...belts.map((b) => (b.id === "belt-red-35" ? { ...b, z: 37.5 } : b)),
  ...[
    { x: 35.5, z: -1 },
    { x: 38, z: 18.5 },
    { x: 41, z: 18.5 },
  ].map((p) => ({ id: `raid-red-${p.x}-${p.z}`, team: "red" as const, ...p, w: 3, d: 4 })),
];

// ---- The dugout and the generator --------------------------------------------

/** The dugout's room and the steps down to it, off the bay behind the support trench, and how deep it lies. */
export const room = { x0: 82, x1: 88, z0: -30, z1: -24, floor: -0.8, ceiling: 1.4 };
export const steps = { x0: 79, x1: 82, z0: -27, z1: -25, falls: 0.2 };
/** The side trench the generator stands in, and the generator. */
export const pit = { x0: 70, x1: 74, z0: 32, z1: 35 };
export const generator = { x: 72.4, z: 34.2 };
/** Where its lever is worked from. */
export const lever = { x: 72.3, z: 33.4 };
/** Where he stands who sleeps in the dugout, and the officer's round of it: the map table, the stove, the door. */
export const bunks: Spot[] = [
  { x: 83.4, z: -29.4, yaw: east },
  { x: 86, z: -29.4, yaw: east },
];
export const bunkHeight = 0.42;
export const officerBeat: Spot[] = [
  { x: 85, z: -27, yaw: east },
  { x: 83, z: -25, yaw: west },
  { x: 87, z: -25, yaw: south },
];
/** The way up out of it for a man in there: off the bunks and clear of the frame of the door. */
export const wayOut = (map: MapDefinition, p: Vec): Post[] =>
  [
    { x: Math.min(p.x, 84.6), z: -28.4 },
    { x: room.x0 + 0.8, z: (steps.z0 + steps.z1) / 2 },
    { x: steps.x0 - 1, z: (steps.z0 + steps.z1) / 2 },
  ].map((o) => ({ ...o, y: groundHeight(o.x, o.z, map), yaw: west }));
export const inDugout = (p: Vec & { y?: number }) =>
  p.x > steps.x0 && p.x < room.x1 && p.z > room.z0 && p.z < room.z1 && (p.y ?? 0) < room.ceiling;

/** Electric bulbs on the German trench walls and in the dugout, all fed by the generator: x, height over the floor, z. */
const bulbs: [x: number, up: number, z: number][] = [
  [44.2, 2, -17],
  [44.2, 2, -4],
  [44.2, 2, 11],
  [52.2, 2, 21],
  [52.2, 2, 32],
  [52.2, 2, -13.2],
  [52.2, 2, 3.2],
  [60.2, 2, -14],
  [60.2, 2, 8],
  [67.6, 2, -21.4],
  [76, 2, -26.6],
  [68.2, 2, 22],
  [69, 2, 30],
  [85, 2, -26.6],
  [71.4, 2, 32.5],
];
/** The searchlight, on a timber stand behind the support trench. */
export const searchlight = { x: 75.5, z: 6, up: 5.2 };
export const raidPower = (map: MapDefinition): NonNullable<MapDefinition["power"]> => ({
  lamps: bulbs.map(([x, up, z]) => ({ x, y: groundHeight(x + (x === 76 || x === 85 || x === 71.4 ? 0 : 0.9), z, map) + up, z })),
  searchlight: { ...searchlight, y: groundHeight(searchlight.x, searchlight.z, map) + searchlight.up },
});

/** The same ground with the dugout, its steps and the generator's side trench dug into it. */
export function digRaid(map: MapDefinition): MapDefinition {
  const old = map.terrain!,
    heights = old.heights.slice();
  const dig = (x0: number, x1: number, z0: number, z1: number, h: (x: number) => number) => {
    for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) heights[(z + map.depth / 2) * old.columns + x + map.width / 2] = h(x);
  };
  dig(room.x0, room.x1, room.z0, room.z1, () => room.floor);
  dig(steps.x0, steps.x1, steps.z0, steps.z1, (x) => -steps.falls * (x - steps.x0 + 1));
  dig(pit.x0, pit.x1, pit.z0, pit.z1, () => 0);
  for (const { bay } of stacks) dig(bay.x0, bay.x1, bay.z0, bay.z1, () => 0);
  for (const d of drains) dig(d.from, d.to, d.z - drainRules.wide, d.z + drainRules.wide, () => d.floor);
  // The ways in, so whoever finds his way by the trenches finds these too.
  const ways = [
    [
      { x: 76, z: -24 },
      { x: 78, z: -26 },
      { x: 80.5, z: -26 },
      { x: 83, z: -26 },
      { x: 84.6, z: -27.4 },
      { x: 86.5, z: -25 },
    ],
    [
      { x: 69, z: 33 },
      { x: 71.2, z: 33 },
    ],
    ...stacks.map(({ fuse }) => [{ x: 46.8, z: fuse.z }, fuse]),
  ].map((points) => ({ team: "red" as const, entrance: points[0], points }));
  const dug: MapDefinition = { ...map, terrain: { ...old, heights, branchRoutes: [...(old.branchRoutes ?? []), ...ways] } };
  dug.terrain!.banks = buildTrenchBanks(dug);
  // The earth over the room: a strip to each metre, as high as the ground was before it was dug.
  const roof: Box[] = [];
  for (let x = steps.x1 - 1; x < room.x1 + 1; x++) {
    const top = groundHeight(x + 0.5, (room.z0 + room.z1) / 2, map) + 0.03;
    const z0 = x < room.x0 ? steps.z0 - 1 : room.z0 - 1,
      z1 = x < room.x0 ? steps.z1 + 1 : room.z1 + 1;
    roof.push({
      id: `raid-roof-${x}`,
      x: x + 0.5,
      z: (z0 + z1) / 2,
      w: 1,
      d: z1 - z0,
      h: top - room.ceiling,
      baseY: room.ceiling,
      kind: "bunker",
      walkable: true,
    });
  }
  dug.boxes = [
    ...map.boxes,
    ...roof,
    ...bunks.map((b, i) => ({
      id: `raid-bunk-${i}`,
      x: b.x,
      z: b.z,
      w: 2.2,
      d: 0.9,
      h: bunkHeight,
      baseY: room.floor,
      kind: "bunker" as const,
      walkable: true,
    })),
    // Bombs in their crates, at the back of each bay.
    ...stacks.flatMap(({ bay, fuse }, i) =>
      [-0.5, 0.5].map((side) => ({
        id: `raid-shells-${i}${side < 0 ? "a" : "b"}`,
        x: bay.x1 - 0.75,
        z: fuse.z + side,
        w: 0.9,
        d: 0.8,
        h: 0.85,
        baseY: 0,
        kind: "wood" as const,
        farmProp: "crate" as const,
      })),
    ),
    ...drains.map((d, i) => ({
      id: `raid-drain-${i}`,
      x: d.x,
      z: d.z,
      w: d.w,
      d: d.d,
      h: drainRules.block,
      baseY: d.floor + drainRules.high,
      kind: "sandbag" as const,
    })),
    { id: "raid-table", x: dugout.x + 0.5, z: dugout.z, w: 0.9, d: 1.7, h: 0.8, baseY: room.floor, kind: "bunker" },
    { id: "raid-generator", x: generator.x, z: generator.z, w: 1.9, d: 0.9, h: 1.05, baseY: 0, kind: "bunker" },
  ];
  return dug;
}
