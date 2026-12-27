// The places of Eye in the Sky on the Spring Offensive, and which of them this
// go at it uses (src/missions/variety.ts).
import { groundHeight, type MapDefinition } from "../../map";
import type { MissionState, Post } from "../types";
import { deal, pick } from "../variety";

type Spot = { x: number; z: number; yaw?: number };
export const on = (map: MapDefinition, s: Spot): Post => ({ ...s, y: groundHeight(s.x, s.z, map) });

/** Our trench, where the party stands to. */
export const lines = { x: -43, z: -13 };
/** The ruined church: both airmen are brought here. */
export const church = { x: 2.5, z: -19 };
/** Where each of them is laid down in it. */
export const pews = [
  { x: 1.2, z: -21.5 },
  { x: 4.2, z: -21.5 },
];

/** About the chalk quarry: where she came down, how she lies, and the way in to the man stuck in her. */
export const wrecks = [
  { x: 46, z: -50, yaw: 1.2, pitch: -0.3, roll: 0.32, stuck: { x: 44, z: -46.5 } },
  { x: 60, z: -46, yaw: -2.2, pitch: -0.22, roll: -0.35, stuck: { x: 58, z: -42.5 } },
  { x: 46, z: -35.5, yaw: 2.5, pitch: -0.26, roll: 0.28, stuck: { x: 42.6, z: -36.8 } },
];
/** The way the guards take their prisoner: from where they caught him to a slope down into their own trench. */
export const marches = [
  { from: { x: 40, z: 54 }, to: { x: 97, z: 44 } },
  { from: { x: 38, z: 30 }, to: { x: 96, z: 8 } },
  { from: { x: 50, z: -72 }, to: { x: 97, z: -40 } },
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
  { x: 74, z: 14 },
  { x: 72, z: -30 },
  { x: 30, z: 26 },
  { x: 18, z: -58 },
  { x: 76, z: 48 },
  { x: 74, z: -66 },
];
export const doors = [
  { x: 92, z: -62 },
  { x: 90, z: -40 },
  { x: 76, z: -20 },
  { x: 90, z: 6 },
  { x: 70, z: -72 },
  { x: 72, z: 26 },
  { x: 90, z: 42 },
  { x: 88, z: 68 },
  { x: 58, z: 74 },
  { x: 16, z: -68 },
  { x: 30, z: 58 },
];

/** Her way in over our own trench, low, and where she is for a squad that has seen it before. */
export const wayIn = [
  { x: -120, z: 82 },
  { x: -70, z: 62 },
  { x: -42, z: 34 },
  { x: -40, z: -8 },
  { x: -34, z: -48 },
];
export const inFrom = { first: { x: -178, z: 12 }, again: { x: -78, z: 66 } };
/** The men who go over with the party, to draw the enemy's eye: from the trench, and to where. */
export const others = [
  { at: { x: -39.5, z: -24 }, to: { x: -14, z: 30 } },
  { at: { x: -39.5, z: -20.5 }, to: { x: -10, z: 36 } },
  { at: { x: -39.5, z: -16 }, to: { x: -12, z: 24 } },
  { at: { x: -40, z: 30 }, to: { x: -4, z: 42 } },
  { at: { x: -40, z: 33 }, to: { x: 0, z: 34 } },
  { at: { x: -40, z: 36 }, to: { x: -2, z: 48 } },
  { at: { x: -40, z: 40 }, to: { x: 2, z: 54 } },
  { at: { x: -40, z: 43 }, to: { x: -6, z: 60 } },
];

/** Where the squads of the big attack step off, and the two ways a tank can come at the church. */
export const lanes = [
  { x: 94, z: -52 },
  { x: 94, z: -26 },
  { x: 93, z: 0 },
  { x: 93, z: 24 },
  { x: 90, z: 46 },
];
export const tankWays = [
  { park: { x: 118, z: -28 }, from: { x: 90, z: -12 }, to: { x: 30, z: -12 } },
  { park: { x: 114, z: 24 }, from: { x: 90, z: 12 }, to: { x: 30, z: 12 } },
];
/** The car's way up to the church, and from there to the railhead: down the street, and west where the trenches are filled. */
export const roadIn = [
  { x: -64, z: -1 },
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
  { x: 2.9, z: 53 },
  { x: 2.9, z: 57.5 },
  { x: 1.4, z: 60.8 },
  { x: -1.8, z: 62.2 },
  { x: -7, z: 62 },
  { x: -50, z: 62 },
  { x: -95, z: 62 },
];
/** Sandbags that stand in its way there, and are cleared before it comes. */
export const cleared = ["so-square-bags", "so-crossroads-bags-1"];
/** Those who have got round behind the village and wait beside that road. */
export const blocks = [
  { x: 14, z: 40, yaw: -Math.PI / 2 },
  { x: -12, z: 52, yaw: 0.6 },
  { x: -24, z: 72, yaw: 0.3 },
  { x: 13, z: 66, yaw: -1.2 },
  { x: -30, z: 53, yaw: 2.6 },
  { x: -9, z: 26, yaw: 1.4 },
  { x: -20, z: 50, yaw: 2.2 },
  { x: 16, z: 26, yaw: -1.6 },
];
