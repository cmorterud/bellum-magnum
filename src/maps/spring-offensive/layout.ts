import type { Vec } from "../../engine/vec";
import { springPlaces, wideSpringPlaces } from "../../job-places";
import type { GunCarPlan } from "../../gun-cars";
import { wideSpringGunCars } from "./gun-cars";

// Where Spring Offensive's flags stand, and all that goes with them: the lines'
// gaps, the tank lane, the covered ways and the trenches between lines
// (src/spring-offensive-map.ts builds the field from one of these).
//
// `today` is the field players fight on. `wide`, on trial (src/wide-flags.ts),
// stands the outer lanes 20 m nearer the edges of the same field, and brings
// the tank lane and the covered ways into the open ground that leaves between
// the lanes.
type Gap = [number, number];
type Spread = Vec & { half: number };
/** A way out of a covered way: at x, z on its middle, to the north (-1) or the south, its foot `off` metres out. */
type WayOut = [x: number, z: number, direction: 1 | -1, off: number];
export interface SpringLayout {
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
  /** Where the machine-gun cars on trial stand, when not where the map's traits say (src/gun-cars.ts). */
  gunCars?: GunCarPlan;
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

const todayLane = { z0: 57, z1: 67 };
export const today: SpringLayout = {
  sites: {
    keep: { x: -88, z: -44 },
    hq: { x: -90, z: -6 },
    railhead: { x: -88, z: 48 },
    brickworks: { x: -6, z: -50 },
    windmill: { x: 4, z: 52 },
    quarry: { x: 46, z: -48 },
    hill: { x: 40, z: 0 },
    lane: { x: 46, z: 46 },
    shellDump: { x: 113, z: -34 },
    kitchen: { x: 113, z: 46 },
    howitzer: { x: 115, z: 24 },
  },
  tankLane: todayLane,
  postGaps: [
    [-100, -62],
    [-46, -27],
    [-13, 5],
    [19, 28],
    [44, 100],
  ],
  outpostGaps: [
    // The covered ways run through at z -76, 30 and 78.
    [-81, -71],
    [-61, -35],
    [-14, 14],
    [24, todayLane.z1],
    [74, 84],
  ],
  // The north hollow passes the quarry and the brickworks and comes into the
  // battle-zone trench; the hollow road passes the hill and the sunken lane and
  // comes out between the village and the windmill, behind both; the old railway
  // cutting leaves the sunken lane and runs behind the windmill into the
  // battle-zone trench. From that trench the north and south ways go on by the
  // communication trenches to a slope up beside the keep and the railhead.
  northHollow: [
    { x: 80, z: -76 },
    { x: 20, z: -77 },
    { x: -28, z: -75 },
    { x: -50, z: -68 },
    { x: -71, z: -72 },
  ],
  hollowRoad: [
    { x: 78, z: 30 },
    { x: 32, z: 30 },
    { x: 12, z: 34 },
    { x: -10, z: 36 },
    { x: -24, z: 34 },
  ],
  oldCutting: [
    { x: 44, z: 78 },
    { x: -66, z: 78 },
  ],
  toKeep: [
    { x: -74.5, z: -72 },
    { x: -74.5, z: -66 },
    { x: -71, z: -66 },
    { x: -71, z: -62 },
    { x: -89, z: -62 },
    { x: -89, z: -58 },
  ],
  toRailhead: [
    { x: -73, z: 78 },
    { x: -73, z: 76 },
    { x: -92, z: 76 },
  ],
  northOuts: [
    [58, -76.5, 1, 2],
    // Behind the quarry, then behind the brickworks.
    [31, -77, 1, 2],
    [6, -76.5, 1, 2],
    [-22, -75, 1, 2],
    [-54, -69, 1, 2],
  ],
  roadOuts: [
    [26, 31, -1, 2],
    [20, 32.5, 1, 2],
    // Into the orchard behind the village, and behind the windmill.
    [-11, 36, -1, 2],
    [-14, 35.5, 1, 2],
  ],
  keepSlope: { ramp: { x: -89, z: -54, w: 3, d: 7, high: 1.2, direction: 1 }, floor: { x: -89, z: -53, w: 3, d: 7 } },
  railheadSlope: { ramp: { x: -92, z: 71, w: 4, d: 8, high: bank, direction: -1 } },
  railBarrels: -3,
  comms: {
    blue: [
      // The old railway cutting serves the south.
      [-50, -18, 34],
      [-62, -20, 24, 76],
    ],
    red: [
      [-52, -12, 28, 76],
      [-64, -18, 20, 78],
    ],
  },
  rearRamps: [-44, 0, 40],
  sallies: { blue: [-52, -20, 40], red: [-40, 8, 44] },
  secondSallies: { blue: [-36, 12, 48], red: [-36, 12, 48] },
  dugouts: [
    [-48, 6, 52],
    [-28, 22, 70],
  ],
  copses: [
    [-52, -74, 16],
    [118, -72, 14],
    [-124, 74, 10],
    [60, 80, 10],
    [-40, 80, 8],
  ],
  jobPlaces: springPlaces,
  ctfPosts: [-48, 44],
  gunRaid: { blue: { x: -130, z: 12, half: 24 }, red: { x: -32, z: 40, half: 34 } },
  dumpDefence: { red: { x: 135, z: -8, half: 24 }, blue: { x: 58, z: -30, half: 40 } },
  dumpAttack: { blue: { x: 78, z: -30, half: 34 }, red: { x: 133, z: 6, half: 24 } },
};

export const wide: SpringLayout = {
  sites: {
    ...today.sites,
    keep: { x: -88, z: -68 },
    railhead: { x: -88, z: 66 },
    brickworks: { x: -6, z: -67 },
    windmill: { x: 4, z: 66 },
    quarry: { x: 46, z: -66 },
    lane: { x: 48, z: 66 },
    shellDump: { x: 113, z: -60 },
    kitchen: { x: 113, z: 66 },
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
  ],
  hollowRoad: [
    { x: 78, z: 30 },
    { x: 32, z: 30 },
    { x: 12, z: 33 },
    { x: -10, z: 34 },
    { x: -24, z: 33 },
  ],
  oldCutting: [
    { x: 44, z: 81 },
    { x: -66, z: 81 },
  ],
  toKeep: [
    { x: -74.3, z: -38 },
    { x: -74.3, z: -46 },
    { x: -71.4, z: -46 },
    { x: -71.4, z: -54 },
    { x: -89, z: -54 },
    { x: -89, z: -58 },
  ],
  toRailhead: [
    { x: -71, z: 81 },
    { x: -71, z: 76 },
    { x: -92, z: 76 },
  ],
  northOuts: [
    [58, -38.5, -1, 2],
    // Behind the quarry and the hill, then behind the brickworks and the village.
    [31, -39.5, -1, 2],
    [22, -40, 1, 2],
    [-20, -38, -1, 2],
    [-24, -38, 1, 2],
    [-54, -36.5, -1, 2],
  ],
  roadOuts: [
    [26, 31, -1, 2],
    [20, 32, 1, 2],
    [-11, 34, -1, 2],
    [-15, 33.5, 1, 2],
  ],
  keepSlope: { ramp: { x: -89, z: -58, w: 3, d: 7, high: 1.2, direction: -1 }, floor: { x: -89, z: -59, w: 3, d: 7 } },
  // Into the railway cutting itself, beside the flag.
  railheadSlope: { ramp: { x: -92, z: 72, w: 4, d: 7, high: 1.3, direction: -1 }, floor: { x: -92, z: 71, w: 4, d: 7 } },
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
    [-54, -54, 16],
    [88, -56, 14],
    [-126, -30, 10],
    [66, 62, 10],
    [-28, 61, 8],
  ],
  jobPlaces: wideSpringPlaces,
  gunCars: wideSpringGunCars,
  ctfPosts: [-66, 64],
  gunRaid: { blue: { x: -130, z: 28, half: 24 }, red: { x: -32, z: 48, half: 34 } },
  dumpDefence: { red: { x: 135, z: -34, half: 24 }, blue: { x: 58, z: -44, half: 40 } },
  dumpAttack: { blue: { x: 78, z: -48, half: 34 }, red: { x: 133, z: -20, half: 24 } },
};
