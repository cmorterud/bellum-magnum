// Where and when a cavalry charge is ridden: everything about one charge that
// is not a rule. The mission (src/missions/charge.ts), the riders' course
// (course.ts) and the field (src/beersheba-map.ts) all read it from here, so
// the same charge can be set somewhere else by writing another one of these.
//
// A field is laid out so that the charge goes toward -x: the riders start far
// out at +x on the open plain and the enemy waits round the middle of the map.
import type { Vec } from "../engine/vec";

export interface ChargeSetting {
  /** Where the first line forms up, and how high its ridge stands above the plain. */
  start: number;
  ridge: number;
  /** The lines of riders: how many, how many men in each, metres between men and between lines. */
  lines: { count: number; men: number; apart: number; ahead: number; behind: number };
  /** Seconds on the ridge before the whistle. */
  muster: number;
  /** The ride, pace by pace (`paces` in horse.ts), and how far each goes. The last goes on to the end. */
  legs: { pace: number; metres: number }[];
  /** The enemy's trenches, the first to be met first: straight pieces, north to south. */
  trenches: { id: string; pieces: { x: number; from: number; to: number }[] }[];
  /** Machine guns that still cover the way in once the first trench is crossed; a harder level mans more of them, in this order. */
  posts: (Vec & { id: string; name: string; yaw: number })[];
  /** What the enemy means to blow up. */
  wells: (Vec & { id: string; name: string })[];
  /** Where the enemy's engineers come from, and where they hold out. */
  town: Vec;
  /** The guns that open the way: shells a second, and how far ahead of the first line they lift. */
  guns: { rate: number; lift: number };
  /** Half the width of the ground the enemy holds. */
  half: number;
  words: { muster: string; wells: string; well: string; won: string };
}

/**
 * Beersheba, 31 October 1917, an hour before dark: the 4th Light Horse Brigade
 * goes over open ground at two lines of trenches, for the wells behind them.
 */
export const beersheba: ChargeSetting = {
  start: 958,
  ridge: 9,
  lines: { count: 3, men: 32, apart: 3.4, ahead: 17, behind: 22 },
  muster: 20,
  legs: [
    { pace: 2, metres: 120 },
    { pace: 3, metres: 230 },
    { pace: 4, metres: 560 },
  ],
  trenches: [
    {
      id: "first",
      pieces: [
        { x: 60, from: -76, to: -52 },
        { x: 56, from: -52, to: -24 },
        { x: 61, from: -24, to: 6 },
        { x: 57, from: 6, to: 32 },
        { x: 61, from: 32, to: 56 },
        { x: 57, from: 56, to: 76 },
      ],
    },
    {
      id: "second",
      pieces: [
        { x: 14, from: -66, to: -38 },
        { x: 18, from: -38, to: -10 },
        { x: 14, from: -10, to: 18 },
        { x: 18, from: 18, to: 44 },
        { x: 14, from: 44, to: 66 },
      ],
    },
  ],
  posts: [
    { id: "north", name: "North gun", x: -8, z: -46, yaw: Math.PI / 2 },
    { id: "south", name: "South gun", x: -8, z: 46, yaw: Math.PI / 2 },
    { id: "centre", name: "Centre gun", x: -12, z: 3, yaw: Math.PI / 2 },
    { id: "yard", name: "Yard gun", x: -40, z: 25, yaw: Math.PI / 2 },
  ],
  wells: [
    { id: "well-a", name: "North well", x: -52, z: -40 },
    { id: "well-b", name: "Middle well", x: -64, z: 4 },
    { id: "well-c", name: "South well", x: -50, z: 44 },
  ],
  town: { x: -96, z: 0 },
  guns: { rate: 4.5, lift: 60 },
  half: 76,
  words: {
    muster: "Get ready. Wait for the whistle",
    wells: "Save the wells",
    well: "well",
    won: "The wells are safe. The horses can drink",
  },
};

/** Where a trench runs at this height of the map, or undefined past its ends. */
export const trenchAt = (t: ChargeSetting["trenches"][number], z: number) => t.pieces.find((p) => z >= p.from && z < p.to)?.x;
