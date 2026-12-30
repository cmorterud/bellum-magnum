// The places of Eye in the Sky on the Spring Offensive, and which of them this
// go at it uses (src/missions/variety.ts).
import { groundHeight, type MapDefinition } from "../../map";
import type { MissionState, Post } from "../types";
import { deal, pick } from "../variety";

type Spot = { x: number; z: number; yaw?: number };
export const on = (map: MapDefinition, s: Spot): Post => ({ ...s, y: groundHeight(s.x, s.z, map) });

/** Our trench, where the party stands to. */
export const lines = { x: -55, z: -13 };
/** The ruined church: both airmen are brought here. */
export const church = { x: 2.5, z: -19 };
/** Where each of them is laid down in it. */
export const pews = [
  { x: 1.2, z: -21.5 },
  { x: 4.2, z: -21.5 },
];

/** About the chalk quarry: where she came down, how she lies, and the way in to the man stuck in her. */
export const wrecks = [
  { x: 76, z: -68, yaw: 1.2, pitch: -0.3, roll: 0.32, stuck: { x: 74, z: -64.5 } },
  { x: 97, z: -56, yaw: -2.2, pitch: -0.22, roll: -0.35, stuck: { x: 95, z: -52.5 } },
  { x: 76, z: -53.5, yaw: 2.5, pitch: -0.26, roll: 0.28, stuck: { x: 72.6, z: -52.6 } },
];
/** The way the guards take their prisoner: from where they caught him to a slope down into their own trench. */
export const marches = [
  { from: { x: 70, z: 54 }, to: { x: 129, z: 60 } },
  { from: { x: 60, z: 20 }, to: { x: 128, z: 8 } },
  { from: { x: 58, z: -74 }, to: { x: 129, z: -60 } },
];
export const wreckOf = (m: Pick<MissionState, "seed">) => pick(m, "wreck", wrecks);
export const marchOf = (m: Pick<MissionState, "seed">) => pick(m, "march", marches);

/** Who is by the wreck already, about it in a ring. */
export const watchOf = (map: MapDefinition, m: Pick<MissionState, "seed">, n: number): Post[] => {
  const w = wreckOf(m);
  return deal(m, "watch", [-2.6, -1.7, -0.8, 0.2, 1.1, 2, 2.9], n).map((a, i) => {
    const far = 7 + (i % 3) * 3;
    return on(map, { x: w.x + Math.sin(a) * far, z: w.z - Math.cos(a) * far, yaw: -Math.PI / 2 });
  });
};

/** Where the machine guns that reach for the aeroplane are set up, and where the rest of them come from. */
export const pits = [
  { x: 104, z: 14 },
  { x: 102, z: -28 },
  { x: 34, z: 22 },
  { x: 22, z: -58 },
  { x: 106, z: 54 },
  { x: 104, z: -66 },
];
export const doors = [
  { x: 124, z: -62 },
  { x: 122, z: -44 },
  { x: 108, z: -20 },
  { x: 122, z: 6 },
  { x: 102, z: -72 },
  { x: 104, z: 24 },
  { x: 122, z: 42 },
  { x: 120, z: 68 },
  { x: 90, z: 74 },
  { x: 20, z: -68 },
  { x: 34, z: 58 },
];

/** Her way in over our own trench, low, and where she is for a squad that has seen it before. */
export const wayIn = [
  { x: -132, z: 82 },
  { x: -82, z: 62 },
  { x: -54, z: 34 },
  { x: -52, z: -8 },
  { x: -42, z: -48 },
];
export const inFrom = { first: { x: -178, z: 12 }, again: { x: -90, z: 66 } };
/** The men who go over with the party, to draw the enemy's eye: from the trench, and to where. */
export const others = [
  { at: { x: -51.5, z: -24 }, to: { x: -13, z: 28 } },
  { at: { x: -51.5, z: -20.5 }, to: { x: -10, z: 36 } },
  { at: { x: -51.5, z: -16 }, to: { x: -12, z: 24 } },
  { at: { x: -52, z: 30 }, to: { x: -4, z: 42 } },
  { at: { x: -52, z: 33 }, to: { x: 0, z: 34 } },
  { at: { x: -52, z: 36 }, to: { x: -2, z: 48 } },
  { at: { x: -52, z: 40 }, to: { x: 2, z: 54 } },
  { at: { x: -52, z: 43 }, to: { x: -8, z: 58 } },
];

/** Where the squads of the big attack step off, and the two ways a tank can come at the church. */
export const lanes = [
  { x: 100, z: -46 },
  { x: 100, z: -24 },
  { x: 100, z: 0 },
  { x: 100, z: 24 },
  { x: 98, z: 46 },
];
export const tankWays = [
  { park: { x: 150, z: -28 }, from: { x: 100, z: -12 }, to: { x: 30, z: -12 } },
  { park: { x: 146, z: 24 }, from: { x: 100, z: 12 }, to: { x: 30, z: 12 } },
];
/** The car's way up to the church, and from there to the railhead: down the street, and west where the trenches are filled. */
export const roadIn = [
  { x: -84, z: -1 },
  { x: -30, z: -1.2 },
  { x: -7, z: -0.4 },
];
export const roadHome = [
  { x: -7, z: -0.4 },
  { x: -4, z: 0 },
  { x: -1, z: 1.4 },
  { x: 0.9, z: 4 },
  { x: 1.8, z: 8 },
  { x: 2.6, z: 14 },
  { x: 2.7, z: 35 },
  { x: 2.9, z: 41 },
  { x: 2.4, z: 44 },
  { x: 0.6, z: 46.4 },
  { x: -3, z: 47.2 },
  { x: -9, z: 47 },
  { x: -60, z: 47 },
  { x: -102, z: 47 },
  { x: -109, z: 49 },
  { x: -109, z: 55 },
];
/** Sandbags that stand in its way there, and are cleared before it comes. */
export const cleared = ["so-square-bags", "so-crossroads-bags-1"];
/** Those who have got round behind the village and wait beside that road. */
export const blocks = [
  { x: 14, z: 40, yaw: -Math.PI / 2 },
  { x: -12, z: 57, yaw: 0.6 },
  { x: -24, z: 56, yaw: 0.3 },
  { x: 13, z: 54, yaw: -1.2 },
  { x: -30, z: 39, yaw: 2.6 },
  { x: -9, z: 26, yaw: 1.4 },
  { x: -46, z: 56, yaw: 0.4 },
  { x: 16, z: 26, yaw: -1.6 },
];
