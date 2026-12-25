// Where things are in Lights Out: the ground of Ypres at night
// (src/night-map.ts), given on the plan. Heights come from the ground itself.
import type { BackdropBox } from "../backdrop";
import type { Vec } from "../engine/vec";
import { groundHeight, type MapDefinition, type WireSegment } from "../map";

const west = -Math.PI / 2,
  east = Math.PI / 2,
  north = 0,
  south = Math.PI;
export type Spot = { x: number; z: number; yaw?: number };

/** The British front trench, behind the lane through our own wire: out from here, and home to here. */
export const jumpOff = { x: -45, z: -1 };
export const starts: Spot[] = [-1, 1, -3, 3].map((z) => ({ x: jumpOff.x, z, yaw: east }));
export const phoneLine = { x: 61.7, z: 4.6 };
export const dugout = { x: 70, z: -26.4 };
/** The gas gong in the support trench, by its fire: whoever reaches it wakes them all. */
export const gong = { x: 61.2, z: -4.5 };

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
 * The German wire without its gaps, but for the patrol's gate at the south
 * end: a raid cuts its own way in. The last few join the belts where the line
 * steps back, and nothing stood across the step.
 */
export const closedWire = (belts: readonly WireSegment[]): WireSegment[] => [
  ...belts,
  ...[
    { x: 36.5, z: -37 },
    { x: 35.5, z: -1 },
    { x: 38, z: 18.5 },
    { x: 41, z: 18.5 },
    { x: 40.5, z: 33.5 },
  ].map((p) => ({ id: `raid-red-${p.x}-${p.z}`, team: "red" as const, ...p, w: 3, d: 4 })),
];

/** A shell case hung from a trestle, with its striker. */
export function gongBoxes(map: MapDefinition, at: Vec = gong): BackdropBox[] {
  const y = groundHeight(at.x, at.z, map),
    x = at.x + 0.55,
    wood = "#4a3a28",
    brass = "#a9863f";
  return [
    { x, y, z: at.z - 0.42, w: 0.08, h: 1.75, d: 0.08, color: wood },
    { x, y, z: at.z + 0.42, w: 0.08, h: 1.75, d: 0.08, color: wood },
    { x, y: y + 1.7, z: at.z, w: 0.09, h: 0.09, d: 1.05, color: wood },
    { x, y: y + 1.5, z: at.z, w: 0.02, h: 0.2, d: 0.02, color: "#8d8672" },
    { x, y: y + 0.95, z: at.z, w: 0.17, h: 0.56, d: 0.17, color: brass },
    { x, y: y + 0.93, z: at.z, w: 0.21, h: 0.04, d: 0.21, color: brass },
    { x: x - 0.02, y: y + 1.05, z: at.z + 0.3, w: 0.05, h: 0.62, d: 0.05, color: wood },
  ];
}
