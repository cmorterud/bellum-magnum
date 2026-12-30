import type { Vec } from "../../engine/vec";
import type { MapDefinition, PhaseSpawn } from "../../map";
import { springPlaces } from "../../job-places";

// Where Spring Offensive's flags stand, and all that goes with them: the lines'
// gaps, the tank lane, the covered ways and the trenches between lines
// (src/spring-offensive-map.ts builds the field from this).
//
// 352 m from front to back, with over 60 m between neighbouring flags: "too
// boxed in" at 288 m and 40 to 55 (Cody, 2026-12-30). The tank lane and the
// covered ways run in the open ground between the three lanes of flags. Much of
// the field is still written in the places of the shorter one: `along` says
// where they lie on this.
type Gap = [number, number];
type Spread = Vec & { half: number };
/** A way out of a covered way: at x, z on its middle, to the north (-1) or the south, its foot `off` metres out. */
type WayOut = [x: number, z: number, direction: 1 | -1, off: number];
export interface SpringLayout {
  /** Metres from front to back: a multiple of 16. */
  playWidth: number;
  /** Where a place this far along the 288 m field lies on this one. */
  along: (x: number) => number;
  /** Where each side comes back on the attack while each row of flags is fought over, west and east. */
  phaseSpawns: { blue: number; red: number }[];
  /** Where Germany stands until the whistle. */
  formUp: PhaseSpawn;
  clock: { start: number; perPhase: number };
  /** Domination's two spawns. Half a metre decides who takes the first flags. */
  evenSpawns: [number, number];
  /** Where each batch of cover scraps between the lines begins, and how many shell holes lie how far from the middle. */
  scraps: number[];
  scars: { count: number; near: number; far: number };
  /** Anti-tank guns, dug in clear of the lines. */
  fieldGuns: { team: "blue" | "red"; x: number; z: number; yaw: number }[];
  sites: Record<
    "keep" | "hq" | "railhead" | "brickworks" | "windmill" | "quarry" | "hill" | "lane" | "shellDump" | "kitchen" | "howitzer",
    Vec
  >;
  tankLane: { z0: number; z1: number };
  /** Open ground between the posts of the British front line, and along the outpost line. */
  postGaps: Gap[];
  outpostGaps: Gap[];
  /** Covered ways, east to west, and how each goes on along trenches that are dug anyway. */
  northHollow: Vec[];
  hollowRoad: Vec[];
  oldCutting: Vec[];
  toKeep: Vec[];
  toRailhead: Vec[];
  northOuts: WayOut[];
  roadOuts: WayOut[];
  /** The slopes up out of the trenches at the end of those: beside the keep and the railhead. */
  keepSlope: { ramp: Slope; floor?: Floor };
  railheadSlope: { ramp: Slope; floor?: Floor };
  /** Dips across the covered ways for a car: to the north flags, and where the village street goes on south. */
  carDips: NonNullable<MapDefinition["terrain"]>["ramps"];
  /** How far east of the railhead's flag its barrels stand, clear of that slope. */
  railBarrels: number;
  /** Communication trenches, by the line each starts from. */
  comms: Record<"blue" | "red", [number[], number[]]>;
  /** Ramps to the spawn ground, to the front out of the first line (by side) and the second, and dugouts. */
  rearRamps: number[];
  sallies: Record<"blue" | "red", number[]>;
  secondSallies: Record<"blue" | "red", number[]>;
  dugouts: [number[], number[]];
  copses: [x: number, z: number, trees: number][];
  jobPlaces: Vec[];
  /** Capture the flag's two posts on the British front line. */
  ctfPosts: [number, number];
  /** Changing Orders: where each side comes back for the railway gun and the shell dump. */
  gunRaid: { blue: Spread; red: Spread };
  dumpDefence: { red: Spread; blue: Spread };
  dumpAttack: { blue: Spread; red: Spread };
}
type Slope = { x: number; z: number; w: number; d: number; high: number; direction: 1 | -1 };
type Floor = { x: number; z: number; w: number; d: number };
const bank = 2.4;

// The village stayed; the redoubts moved 30 m east of it and Germany's lines 32 m,
// the British posts 12 m west and the battle zone and all behind it 24 m.
const stretch: [from: number, to: number][] = [
  [-144, -176],
  [-126, -150],
  [-66, -90],
  [-38, -50],
  [-26, -26],
  [26, 26],
  [36, 66],
  [56, 86],
  [78, 110],
  [138, 170],
  [144, 176],
];
const stretched = (x: number) => {
  const i = Math.max(
      1,
      stretch.findIndex(([from]) => x <= from),
    ),
    [a, a2] = stretch[i - 1],
    [b, b2] = stretch[i];
  return a2 + ((x - a) * (b2 - a2)) / (b - a);
};
const moved = <T extends Vec>(p: T): T => ({ ...p, x: stretched(p.x) });

export const springLayout: SpringLayout = {
  playWidth: 352,
  along: stretched,
  phaseSpawns: [
    { blue: -36, red: 124 },
    { blue: -82, red: 62 },
    { blue: -160, red: -58 },
  ],
  // The support trench, at the back of Germany's first line (Cody, 2026-12-30): its men go up through
  // the trenches while the guns fire.
  formUp: { x: 158, z: 0, trench: true },
  // Dug in ahead of the British redoubts' rear, and between Germany's two trenches.
  fieldGuns: [
    { team: "blue", x: 58, z: -30, yaw: Math.PI / 2 },
    { team: "blue", x: 58, z: 38, yaw: Math.PI / 2 },
    { team: "red", x: 144, z: -28, yaw: -Math.PI / 2 },
    { team: "red", x: 140, z: 38, yaw: -Math.PI / 2 },
  ],
  clock: { start: 420, perPhase: 260 },
  evenSpawns: [-86.5, 121.5],
  scraps: [-26, 34, -84],
  scars: { count: 84, near: 45, far: 92 },
  sites: {
    hq: { x: -114, z: -6 },
    hill: { x: 70, z: 0 },
    howitzer: { x: 147, z: 24 },
    keep: { x: -112, z: -68 },
    railhead: { x: -112, z: 66 },
    brickworks: { x: -6, z: -67 },
    windmill: { x: 4, z: 66 },
    quarry: { x: 76, z: -66 },
    lane: { x: 78, z: 66 },
    shellDump: { x: 145, z: -60 },
    kitchen: { x: 145, z: 66 },
  },
  tankLane: { z0: 42, z1: 52 },
  postGaps: [
    [-100, -74],
    [-58, -27],
    [-13, 5],
    [19, 56],
    [72, 100],
  ],
  outpostGaps: [
    [-100, -53],
    [-43, -33],
    [-14, 14],
    [24, 100],
  ],
  // The north hollow runs between the north and centre lanes, with ways out to
  // both, and the hollow road beside the tank lane between the centre and the
  // south. Only the old railway cutting keeps to the edge.
  northHollow: [
    { x: 80, z: -38 },
    { x: 20, z: -40 },
    { x: -28, z: -38 },
    { x: -50, z: -36 },
    { x: -70, z: -38 },
  ].map(moved),
  hollowRoad: [
    { x: 78, z: 30 },
    { x: 32, z: 30 },
    { x: 12, z: 33 },
    { x: -10, z: 34 },
    { x: -24, z: 33 },
  ].map(moved),
  oldCutting: [
    { x: 44, z: 81 },
    { x: -66, z: 81 },
  ].map(moved),
  toKeep: [
    { x: -74.3, z: -38 },
    { x: -74.3, z: -46 },
    { x: -71.4, z: -46 },
    { x: -71.4, z: -54 },
    { x: -89, z: -54 },
    { x: -89, z: -58 },
  ].map(moved),
  toRailhead: [
    { x: -71, z: 81 },
    { x: -71, z: 76 },
    { x: -92, z: 76 },
  ].map(moved),
  northOuts: [
    [88, -38.6, -1, 2],
    // Behind the quarry and the hill, then behind the brickworks and the village.
    [60, -39.1, -1, 2],
    [50, -39.3, 1, 2],
    [-20, -38, -1, 2],
    [-24, -38, 1, 2],
    [-76, -36.4, -1, 2],
  ],
  roadOuts: [
    [48, 30.7, -1, 2],
    [40, 31.2, 1, 2],
    [-11, 34, -1, 2],
    [-15, 33.5, 1, 2],
  ],
  keepSlope: { ramp: { x: -113, z: -58, w: 3, d: 7, high: 1.2, direction: -1 }, floor: { x: -113, z: -59, w: 3, d: 7 } },
  // Into the railway cutting itself, beside the flag.
  railheadSlope: { ramp: { x: -116, z: 72, w: 4, d: 7, high: 1.3, direction: -1 }, floor: { x: -116, z: 71, w: 4, d: 7 } },
  carDips: [
    { x: -31, z: -32.3, w: 9, d: 7, low: 0.7, high: 2.4, direction: 1, axis: "z" },
    { x: -31, z: -42.7, w: 9, d: 7, low: 0.7, high: 2.4, direction: -1, axis: "z" },
    { x: 2.4, z: 38.9, w: 4.4, d: 7, low: 0.7, high: 2.4, direction: 1, axis: "z" },
    { x: 2.4, z: 27.9, w: 4.4, d: 7, low: 0.7, high: 2.4, direction: -1, axis: "z" },
  ],
  railBarrels: 2.5,
  comms: {
    blue: [
      [-66, -18, 64],
      [-54, -20, 24, 76],
    ],
    red: [
      [-40, -12, 28, 76],
      [-64, -18, 20, 78],
    ],
  },
  rearRamps: [-44, 0, 34],
  sallies: { blue: [-66, -20, 64], red: [-60, 8, 60] },
  // Germany's first is the way into the shell dump.
  secondSallies: { blue: [-26, 12, 56], red: [-74, -26, 12, 56] },
  dugouts: [
    [-42, 6, 58],
    [-28, 22, 70],
  ],
  // Those that stood at the edges, where the flags are now, cover the way between lanes instead.
  copses: [
    [-74, -54, 16],
    [112, -52, 14],
    [-150, -30, 10],
    [98, 62, 10],
    [-34, 61, 8],
  ],
  jobPlaces: springPlaces,
  ctfPosts: [-66, 64],
  gunRaid: { blue: { x: -156, z: 28, half: 24 }, red: { x: -56, z: 48, half: 34 } },
  dumpDefence: { red: { x: 167, z: -34, half: 24 }, blue: { x: 90, z: -44, half: 40 } },
  dumpAttack: { blue: { x: 110, z: -48, half: 34 }, red: { x: 165, z: -20, half: 24 } },
};
