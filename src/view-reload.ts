// What the player sees of a reload that is not a rifle's clip (those are
// src/rifle-reload.ts): the gun is brought up and canted so its working side
// faces the eye, the empty magazine comes off in the hand and leaves the
// view, and a full one goes on. The magazine that leaves is the one that
// comes back, so nothing ever just vanishes.
//
// Presentation only, like every reload here: the simulation fills the
// magazine when its timer ends, and every time below is a fraction of that
// timer. Offsets are metres in the weapon's own frame (x right, y up, -z to
// the muzzle), angles are degrees.
import type { ViewHandPose } from "./view-hand";
import type { WeaponDesign } from "./weapon-design";
import type { WeaponKind } from "./weapons";

type V = readonly [number, number, number];
/** Where something is: an offset and a turn. */
export interface PoseKey {
  t: number;
  at?: V;
  turn?: V;
}
/** What a hand holds: a part of the weapon that may be moving, or a fixed point. */
export type HandHold = "home" | "magazine" | "loader" | "bolt" | "cover" | "point";
export interface HoldKey {
  t: number;
  on: HandHold;
  at?: V;
  pose?: ViewHandPose;
}
export interface ViewReloadPlan {
  /** The gun, from where it is held at the hip. */
  hold: PoseKey[];
  /** The magazine, from its seat. */
  magazine?: PoseKey[];
  /** Loose rounds, a clip or a loader, in the weapon's frame (or the tipped barrel's). */
  loader?: { keys: PoseKey[]; shown: readonly (readonly [number, number])[]; on?: "barrel"; empty?: number };
  /** A feed cover: starts to open, open, starts to shut, shut. */
  cover?: readonly [number, number, number, number];
  right: HoldKey[];
  left: HoldKey[];
  /** The moments a part goes home: the gun jumps in the hands. */
  knocks: readonly { t: number; size: number }[];
}

const home: HoldKey[] = [
  { t: 0, on: "home" },
  { t: 1, on: "home" },
];
const still: V = [0, 0, 0];

// The Lewis: the pan lifts off its post, a fresh one drops on and is slapped down.
const lewis: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.12, at: [-0.07, 0.05, -0.06], turn: [2, 6, 13] },
    { t: 0.4, at: [-0.08, 0.045, -0.06], turn: [0, 7, 15] },
    { t: 0.7, at: [-0.07, 0.055, -0.07], turn: [3, 5, 11] },
    { t: 0.88, at: [-0.05, 0.06, -0.05], turn: [4, 4, 16] },
    { t: 1 },
  ],
  magazine: [
    { t: 0 },
    { t: 0.14 },
    { t: 0.22, at: [0, 0.07, 0.01], turn: [10, 0, -6] },
    { t: 0.4, at: [0.5, -0.32, 0.2], turn: [30, 0, -70] },
    { t: 0.44, at: [0.5, -0.32, 0.2], turn: [20, 0, -60] },
    { t: 0.58, at: [0.08, 0.13, 0.03], turn: [14, 0, -20] },
    { t: 0.65, at: [0, 0.05, 0], turn: [4, 0, 0] },
    { t: 0.68 },
    { t: 1 },
  ],
  right: [
    { t: 0, on: "home" },
    { t: 0.12, on: "magazine", at: [0.11, -0.01, 0.06], pose: "grip" },
    { t: 0.69, on: "magazine", at: [0.11, -0.01, 0.06], pose: "grip" },
    { t: 0.73, on: "magazine", at: [0.04, 0.05, 0.03], pose: "grip" },
    { t: 0.8, on: "bolt", pose: "pinch" },
    { t: 0.93, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: home,
  knocks: [
    { t: 0.68, size: 1 },
    { t: 0.75, size: 0.6 },
    { t: 0.93, size: 0.8 },
  ],
};

// The MG 08/15: cover up, the empty drum off its hook, a full one on, the
// belt's tongue laid across the block, cover slammed, and cocked.
const mg08: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.1, at: [-0.09, 0.05, -0.08], turn: [2, 9, 10] },
    { t: 0.4, at: [-0.11, 0.06, -0.09], turn: [0, 12, 16] },
    { t: 0.7, at: [-0.1, 0.06, -0.09], turn: [2, 9, 12] },
    { t: 0.88, at: [-0.07, 0.065, -0.06], turn: [4, 5, 17] },
    { t: 1 },
  ],
  cover: [0.08, 0.17, 0.73, 0.79],
  magazine: [
    { t: 0 },
    { t: 0.22 },
    { t: 0.28, at: [0.06, 0.03, 0.01], turn: [0, 0, -8] },
    { t: 0.4, at: [0.42, -0.4, 0.2], turn: [20, 0, -50] },
    { t: 0.42, at: [0.42, -0.4, 0.2], turn: [20, 0, -50] },
    { t: 0.55, at: [0.09, 0.05, 0.02], turn: [6, 0, -14] },
    { t: 0.61 },
    { t: 1 },
  ],
  right: [
    { t: 0, on: "home" },
    { t: 0.08, on: "cover", pose: "pinch" },
    { t: 0.17, on: "cover", pose: "pinch" },
    { t: 0.23, on: "magazine", at: [0.05, 0.04, 0.05], pose: "grip" },
    { t: 0.62, on: "magazine", at: [0.05, 0.04, 0.05], pose: "grip" },
    { t: 0.65, on: "point", at: [0.07, 0.085, -0.13], pose: "pinch" },
    { t: 0.7, on: "point", at: [-0.05, 0.1, -0.13], pose: "pinch" },
    { t: 0.74, on: "cover", pose: "press" },
    { t: 0.79, on: "cover", pose: "press" },
    { t: 0.84, on: "bolt", pose: "pinch" },
    { t: 0.94, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: home,
  knocks: [
    { t: 0.17, size: 0.5 },
    { t: 0.61, size: 0.8 },
    { t: 0.79, size: 1.1 },
    { t: 0.94, size: 0.8 },
  ],
};

// The Chauchat: rolled over so its crescent magazine swings out to the right.
const chauchat: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.13, at: [-0.15, 0.1, -0.1], turn: [6, 2, 80] },
    { t: 0.7, at: [-0.16, 0.11, -0.1], turn: [7, 2, 84] },
    { t: 0.82, at: [-0.05, 0.07, -0.05], turn: [4, 3, 14] },
    { t: 0.92, at: [-0.05, 0.07, -0.05], turn: [4, 3, 14] },
    { t: 1 },
  ],
  magazine: [
    { t: 0 },
    { t: 0.16 },
    { t: 0.24, at: [0.02, -0.07, 0.02], turn: [-14, 0, 0] },
    { t: 0.4, at: [0.12, -0.56, 0.2], turn: [-40, 0, 20] },
    { t: 0.43, at: [0.12, -0.56, 0.2], turn: [-40, 0, 20] },
    { t: 0.6, at: [0.01, -0.08, 0.01], turn: [-16, 0, 0] },
    { t: 0.68 },
    { t: 1 },
  ],
  right: [
    { t: 0, on: "home" },
    { t: 0.14, on: "magazine", at: [0.01, -0.14, 0.05], pose: "grip" },
    { t: 0.7, on: "magazine", at: [0.01, -0.14, 0.05], pose: "grip" },
    { t: 0.81, on: "bolt", pose: "pinch" },
    { t: 0.94, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: home,
  knocks: [
    { t: 0.68, size: 1.1 },
    { t: 0.94, size: 0.8 },
  ],
};

// The self-loading rifles: rolled over, the box or the drum pulled out below,
// a full one pushed up, and the bolt let go. `reach` is how low the magazine is held.
const selfLoader = (reach: number): ViewReloadPlan => ({
  hold: [
    { t: 0 },
    { t: 0.13, at: [-0.11, 0.09, -0.08], turn: [6, 2, 62] },
    { t: 0.7, at: [-0.12, 0.1, -0.08], turn: [7, 2, 66] },
    { t: 0.82, at: [-0.05, 0.06, -0.05], turn: [4, 3, 14] },
    { t: 0.92, at: [-0.05, 0.06, -0.05], turn: [4, 3, 14] },
    { t: 1 },
  ],
  magazine: [
    { t: 0 },
    { t: 0.16 },
    { t: 0.24, at: [0.01, -0.09, 0.01], turn: [-10, 0, 0] },
    { t: 0.39, at: [0.14, -0.5, 0.2], turn: [-35, 0, 20] },
    { t: 0.42, at: [0.14, -0.5, 0.2], turn: [-35, 0, 20] },
    { t: 0.6, at: [0, -0.09, 0], turn: [-8, 0, 0] },
    { t: 0.68 },
    { t: 1 },
  ],
  right: [
    { t: 0, on: "home" },
    { t: 0.14, on: "magazine", at: [0.01, -reach, 0.03], pose: "grip" },
    { t: 0.7, on: "magazine", at: [0.01, -reach, 0.03], pose: "grip" },
    { t: 0.81, on: "bolt", pose: "pinch" },
    { t: 0.94, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: home,
  knocks: [
    { t: 0.68, size: 1 },
    { t: 0.94, size: 0.8 },
  ],
});

// The MP 18: the left hand pulls the snail drum off its neck and pushes a full one on.
const mp18: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.13, at: [-0.02, 0.07, -0.07], turn: [3, -7, -16] },
    { t: 0.7, at: [-0.02, 0.075, -0.07], turn: [4, -8, -18] },
    { t: 0.8, at: [-0.05, 0.07, -0.05], turn: [4, 3, 10] },
    { t: 0.92, at: [-0.05, 0.07, -0.05], turn: [4, 3, 10] },
    { t: 1 },
  ],
  magazine: [
    { t: 0 },
    { t: 0.16 },
    { t: 0.23, at: [-0.07, 0.005, 0] },
    { t: 0.38, at: [-0.4, -0.42, 0.16], turn: [0, 0, 50] },
    { t: 0.42, at: [-0.4, -0.42, 0.16], turn: [0, 0, 50] },
    { t: 0.6, at: [-0.08, 0.01, 0.01], turn: [0, 0, 8] },
    { t: 0.68 },
    { t: 1 },
  ],
  right: [
    { t: 0, on: "home" },
    { t: 0.7, on: "home" },
    { t: 0.79, on: "bolt", pose: "pinch" },
    { t: 0.93, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: [
    { t: 0, on: "home" },
    { t: 0.14, on: "magazine", at: [-0.05, -0.03, 0.03], pose: "grip" },
    { t: 0.7, on: "magazine", at: [-0.05, -0.03, 0.03], pose: "grip" },
    { t: 0.8, on: "home" },
    { t: 1, on: "home" },
  ],
  knocks: [
    { t: 0.68, size: 1 },
    { t: 0.93, size: 0.7 },
  ],
};

// Luger and Ruby: the box drops out of the grip, the left hand brings a new
// one up from below and then works the toggle or the slide.
const boxPistol = (rake: number): ViewReloadPlan => ({
  hold: [
    { t: 0 },
    { t: 0.13, at: [-0.08, 0.15, -0.1], turn: [16, -6, -58] },
    { t: 0.7, at: [-0.08, 0.16, -0.1], turn: [18, -8, -66] },
    { t: 0.8, at: [-0.08, 0.08, -0.02], turn: [6, 10, 6] },
    { t: 0.92, at: [-0.08, 0.08, -0.02], turn: [6, 10, 6] },
    { t: 1 },
  ],
  magazine: [
    { t: 0 },
    { t: 0.14 },
    { t: 0.24, at: [0, -0.1, 0.1 * rake] },
    { t: 0.38, at: [0.36, -0.3, 0.1], turn: [-20, 0, 25] },
    { t: 0.381, at: [0.24, -0.44, 0.16], turn: [0, 0, -20] },
    { t: 0.52, at: [0, -0.15, 0.15 * rake] },
    { t: 0.59, at: [0, -0.1, 0.1 * rake] },
    { t: 0.68 },
    { t: 1 },
  ],
  right: home,
  left: [
    { t: 0, on: "home" },
    { t: 0.14, on: "home" },
    { t: 0.3, on: "point", at: [0.24, -0.5, 0.16], pose: "grip" },
    { t: 0.381, on: "magazine", at: [-0.015, -0.05, 0.01], pose: "grip" },
    { t: 0.7, on: "magazine", at: [-0.015, -0.05, 0.01], pose: "grip" },
    { t: 0.76, on: "bolt", pose: "grip" },
    { t: 0.9, on: "bolt", pose: "grip" },
    { t: 1, on: "home" },
  ],
  knocks: [
    { t: 0.68, size: 1 },
    { t: 0.93, size: 0.7 },
  ],
});

// The Mauser C96: a ten-round clip stood on the open action, thumbed down
// into the fixed magazine, and the empty clip pulled out.
const c96: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.13, at: [-0.09, 0.06, -0.06], turn: [2, 12, -12] },
    { t: 0.85, at: [-0.09, 0.065, -0.06], turn: [3, 12, -14] },
    { t: 1 },
  ],
  loader: {
    keys: [
      { t: 0, at: [-0.25, -0.3, 0.2], turn: [0, 0, -60] },
      { t: 0.24, at: [-0.25, -0.3, 0.2], turn: [0, 0, -60] },
      { t: 0.42, at: [-0.03, 0.2, -0.005], turn: [0, 0, -10] },
      { t: 0.48, at: [0, 0.145, -0.005] },
      { t: 0.52, at: [0, 0.145, -0.005] },
      { t: 0.66, at: [0, 0.085, -0.005] },
      { t: 0.68, at: [0, 0.11, -0.005] },
      { t: 0.74, at: [-0.06, 0.22, 0.02], turn: [0, 0, 25] },
      { t: 0.84, at: [-0.4, 0.1, 0.1], turn: [0, 0, 160] },
      { t: 1, at: [-0.4, 0.1, 0.1] },
    ],
    shown: [[0.24, 0.84]],
    empty: 0.665,
  },
  right: home,
  left: [
    { t: 0, on: "home" },
    { t: 0.08, on: "bolt", at: [-0.02, 0.02, 0.02], pose: "grip" },
    { t: 0.14, on: "bolt", at: [-0.02, 0.02, 0.02], pose: "grip" },
    { t: 0.24, on: "loader", at: [-0.035, 0.05, 0.02], pose: "grip" },
    { t: 0.74, on: "loader", at: [-0.035, 0.05, 0.02], pose: "grip" },
    { t: 0.86, on: "point", at: [-0.2, -0.05, 0.12], pose: "grip" },
    { t: 1, on: "home" },
  ],
  knocks: [
    { t: 0.14, size: 0.6 },
    { t: 0.48, size: 0.5 },
    { t: 0.66, size: 0.8 },
    { t: 0.9, size: 0.9 },
  ],
};

// The Webley: broken open, six cases thrown clear, six rounds in together
// from the Prideaux loader many officers bought, and snapped shut.
const webley: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.14, at: [-0.1, 0.06, -0.03], turn: [30, 12, 6] },
    { t: 0.76, at: [-0.1, 0.07, -0.03], turn: [32, 12, 8] },
    { t: 0.9, at: [-0.07, 0.05, -0.02], turn: [6, 6, 3] },
    { t: 1 },
  ],
  loader: {
    on: "barrel",
    keys: [
      { t: 0, at: [0, 0.058, 0.09] },
      { t: 0.15, at: [0, 0.058, 0.09] },
      { t: 0.22, at: [0, 0.1, 0.24], turn: [15, 0, 0] },
      { t: 0.35, at: [0.16, -0.32, 0.34], turn: [150, 40, 40] },
      { t: 0.351, at: [-0.3, -0.35, 0.45], turn: [0, 0, 0] },
      { t: 0.41, at: [-0.3, -0.35, 0.45] },
      { t: 0.58, at: [-0.01, 0.07, 0.25] },
      { t: 0.62, at: [0, 0.058, 0.2] },
      { t: 0.7, at: [0, 0.058, 0.1] },
      { t: 1, at: [0, 0.058, 0.1] },
    ],
    shown: [
      [0.15, 0.35],
      [0.4, 0.8],
    ],
  },
  right: home,
  left: [
    { t: 0, on: "home" },
    { t: 0.08, on: "bolt", at: [-0.01, 0.07, -0.14], pose: "grip" },
    { t: 0.2, on: "bolt", at: [-0.01, 0.07, -0.14], pose: "grip" },
    { t: 0.32, on: "point", at: [-0.24, -0.3, 0.2], pose: "grip" },
    { t: 0.41, on: "loader", at: [-0.02, -0.01, 0.03], pose: "grip" },
    { t: 0.7, on: "loader", at: [-0.02, -0.01, 0.03], pose: "grip" },
    { t: 0.79, on: "bolt", at: [-0.01, 0.03, -0.14], pose: "grip" },
    { t: 0.92, on: "bolt", at: [-0.01, 0.03, -0.14], pose: "grip" },
    { t: 1, on: "home" },
  ],
  knocks: [
    { t: 0.16, size: 0.8 },
    { t: 0.7, size: 0.7 },
    { t: 0.95, size: 1.2 },
  ],
};

// The Lebel: the bolt drawn, and round after round laid in the trough for its tube.
const strokes = 5,
  tubeFrom = 0.22,
  tubeTo = 0.74;
const lebel: ViewReloadPlan = {
  hold: [
    { t: 0 },
    { t: 0.14, at: [-0.02, 0.035, -0.02], turn: [6, -2, 12] },
    { t: 0.84, at: [-0.02, 0.035, -0.02], turn: [6, -2, 12] },
    { t: 1 },
  ],
  loader: {
    keys: Array.from({ length: strokes }, (_, i): PoseKey[] => {
      const span = (tubeTo - tubeFrom) / strokes,
        t = tubeFrom + i * span;
      return [
        { t, at: [0.2, -0.1, 0.16], turn: [20, 0, 0] },
        { t: t + span * 0.5, at: [0.015, 0.1, 0.06], turn: [8, 0, 0] },
        { t: t + span * 0.72, at: [0, 0.055, -0.05] },
        { t: t + span * 0.999, at: [0.2, -0.1, 0.16] },
      ];
    }).flat(),
    shown: Array.from({ length: strokes }, (_, i): [number, number] => {
      const span = (tubeTo - tubeFrom) / strokes;
      return [tubeFrom + i * span, tubeFrom + (i + 0.72) * span];
    }),
  },
  right: [
    { t: 0, on: "home" },
    { t: 0.07, on: "bolt", pose: "pinch" },
    { t: 0.19, on: "bolt", pose: "pinch" },
    { t: tubeFrom, on: "loader", at: [0.015, 0.005, 0.03], pose: "pinch" },
    { t: tubeTo, on: "loader", at: [0.015, 0.005, 0.03], pose: "pinch" },
    { t: 0.79, on: "bolt", pose: "pinch" },
    { t: 0.92, on: "bolt", pose: "pinch" },
    { t: 1, on: "home" },
  ],
  left: home,
  knocks: [
    { t: 0.18, size: 0.5 },
    { t: 0.9, size: 0.8 },
  ],
};

// The trench gun, a shell at a time through the gate in its belly. One round
// of this for each shell, the gun staying up and rolled over between them.
const shells: ViewReloadPlan = {
  hold: [
    { t: 0, at: [-0.1, 0.1, -0.08], turn: [8, 0, 66] },
    { t: 1, at: [-0.1, 0.1, -0.08], turn: [8, 0, 66] },
  ],
  loader: {
    keys: [
      { t: 0, at: [0.12, -0.36, 0.2], turn: [20, 0, 0] },
      { t: 0.42, at: [0.005, -0.1, 0.09], turn: [12, 0, 0] },
      { t: 0.7, at: [0, -0.045, -0.03] },
      { t: 1, at: [0.12, -0.36, 0.2] },
    ],
    shown: [[0, 0.7]],
  },
  right: [
    { t: 0, on: "loader", at: [0.012, -0.02, 0.055], pose: "pinch" },
    { t: 1, on: "loader", at: [0.012, -0.02, 0.055], pose: "pinch" },
  ],
  left: home,
  knocks: [{ t: 0.62, size: 0.6 }],
};

const plans: Record<string, ViewReloadPlan> = {
  lewis,
  mg08,
  chauchat,
  mp18,
  farquhar: selfLoader(0.09),
  mondragon: selfLoader(0.06),
  winchester: selfLoader(0.06),
  luger: boxPistol(0.5),
  ruby: boxPistol(0.2),
  c96,
  webley,
  lebel,
  trenchGun: shells,
};
// The training rifle's box magazine comes out below, as the Chauchat's does.
const trainer: Partial<Record<WeaponKind, ViewReloadPlan>> = { machineGun: lewis, pistol: boxPistol(0), rifle: chauchat };
/**
 * The reload the player sees for this weapon; undefined for a rifle's clip.
 * The training kit has no design of its own, only a kind.
 */
export const viewReloadPlan = (design: WeaponDesign | undefined, kind?: WeaponKind) =>
  design ? (design.clip ? undefined : plans[design.family]) : kind && trainer[kind];

const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const between = <K extends { t: number }>(keys: readonly K[], t: number) => {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i],
    b = keys[i + 1];
  return { a, b, u: smooth((t - a.t) / Math.max(1e-6, b.t - a.t)) };
};
const mix = (a: V, b: V, u: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
  a[2] + (b[2] - a[2]) * u,
];
/** A track of poses at one moment. */
export function poseAt(keys: readonly PoseKey[], t: number) {
  const { a, b, u } = between(keys, t);
  return { at: mix(a.at ?? still, b.at ?? still, u), turn: mix(a.turn ?? still, b.turn ?? still, u) };
}
/** The two holds a hand is between, how far along, and how its fingers are. */
export function holdAt(keys: readonly HoldKey[], t: number) {
  const { a, b, u } = between(keys, t);
  return { from: a, to: b, u, pose: (u < 0.45 ? a : b).pose };
}
/** 0 shut to 1 open. */
export const coverAt = (cover: ViewReloadPlan["cover"], t: number) =>
  cover ? smooth((t - cover[0]) / (cover[1] - cover[0])) * (1 - smooth((t - cover[2]) / (cover[3] - cover[2]))) : 0;
export const loaderShown = (loader: NonNullable<ViewReloadPlan["loader"]>, t: number) => loader.shown.some(([a, b]) => t >= a && t < b);
/** The jolt of parts going home: a quick dip and settle, about 1 at its height. */
export function knockAt(plan: ViewReloadPlan, t: number, seconds: number) {
  let sum = 0;
  for (const k of plan.knocks) {
    const age = (t - k.t) * seconds;
    if (age >= 0 && age < 0.4) sum += k.size * 1.8 * Math.exp(-13 * age) * Math.sin(age * 26);
  }
  return sum;
}

// The guns that stand on a mount: the crewed machine guns, and the Lewis on
// the patrol car. Anyone near sees the belt, strip or pan come off and a new
// one go on; the gunner sees his own hands do it (src/render/mounted-gun.ts).
// Here "magazine" is that feed, from where it sits, and "bolt" the crank or
// cocking handle.
export type MountedFeed = "belt" | "strip" | "pan";
export interface MountedReloadPlan {
  magazine: PoseKey[];
  cover?: ViewReloadPlan["cover"];
  /** The handle is pulled between these. */
  crank: readonly (readonly [number, number])[];
  right: HoldKey[];
  left: HoldKey[];
}
export const mountedReloads: Record<MountedFeed, MountedReloadPlan> = {
  // Cover up, the spent belt drawn out to the right, a fresh one led in from
  // the box, cover down, and the crank worked twice.
  belt: {
    cover: [0.07, 0.15, 0.66, 0.72],
    magazine: [
      { t: 0 },
      { t: 0.19 },
      { t: 0.26, at: [0.07, 0.05, 0.02], turn: [0, 0, 12] },
      { t: 0.38, at: [0.34, -0.42, 0.12], turn: [0, 0, -40] },
      { t: 0.41, at: [0.34, -0.42, 0.12], turn: [0, 0, -40] },
      { t: 0.53, at: [0.1, 0.06, 0.02], turn: [0, 0, 14] },
      { t: 0.62 },
      { t: 1 },
    ],
    crank: [
      [0.77, 0.85],
      [0.86, 0.94],
    ],
    right: [
      { t: 0, on: "home" },
      { t: 0.07, on: "cover", pose: "pinch" },
      { t: 0.15, on: "cover", pose: "pinch" },
      { t: 0.21, on: "magazine", at: [0.03, 0.015, 0.03], pose: "grip" },
      { t: 0.63, on: "magazine", at: [0.03, 0.015, 0.03], pose: "grip" },
      { t: 0.67, on: "cover", pose: "press" },
      { t: 0.72, on: "cover", pose: "press" },
      { t: 0.77, on: "bolt", pose: "pinch" },
      { t: 0.94, on: "bolt", pose: "pinch" },
      { t: 1, on: "home" },
    ],
    left: home,
  },
  // The Hotchkiss: the empty strip pulled out to the left, a full one pushed home.
  strip: {
    magazine: [
      { t: 0 },
      { t: 0.14 },
      { t: 0.24, at: [-0.16, 0, 0] },
      { t: 0.36, at: [-0.5, -0.36, 0.14], turn: [0, 0, 40] },
      { t: 0.4, at: [-0.5, -0.36, 0.14], turn: [0, 0, 40] },
      { t: 0.56, at: [-0.2, 0.01, 0], turn: [0, 0, -4] },
      { t: 0.66 },
      { t: 1 },
    ],
    crank: [[0.76, 0.92]],
    right: [
      { t: 0, on: "home" },
      { t: 0.66, on: "home" },
      { t: 0.76, on: "bolt", pose: "pinch" },
      { t: 0.92, on: "bolt", pose: "pinch" },
      { t: 1, on: "home" },
    ],
    left: [
      { t: 0, on: "home" },
      { t: 0.12, on: "magazine", at: [-0.3, 0.005, 0.02], pose: "grip" },
      { t: 0.68, on: "magazine", at: [-0.3, 0.005, 0.02], pose: "grip" },
      { t: 0.8, on: "home" },
      { t: 1, on: "home" },
    ],
  },
  // The car's Lewis: as the carried one's.
  pan: {
    magazine: lewis.magazine!,
    crank: [[0.82, 0.93]],
    right: [
      { t: 0, on: "home" },
      { t: 0.12, on: "magazine", at: [0.13, -0.01, 0.06], pose: "grip" },
      { t: 0.7, on: "magazine", at: [0.13, -0.01, 0.06], pose: "grip" },
      { t: 0.8, on: "bolt", pose: "pinch" },
      { t: 0.93, on: "bolt", pose: "pinch" },
      { t: 1, on: "home" },
    ],
    left: home,
  },
};
/** How far the handle is back, 0..1. */
export const crankAt = (plan: MountedReloadPlan, t: number) =>
  Math.max(0, ...plan.crank.map(([a, b]) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) : 0)));

// A field gun: the breech swings open, the hot case slides out and drops, and
// the next round is brought up behind it, from the stack beside the layer, and
// rammed. Offsets are from the
// chamber's mouth, on the recoiling barrel.
const fieldGunRound: PoseKey[] = [
  { t: 0, at: [0, 0, -0.14] },
  { t: 0.1, at: [0, 0, -0.14] },
  { t: 0.2, at: [0, -0.02, 0.42], turn: [-6, 0, 0] },
  { t: 0.3, at: [0.04, -1.1, 0.8], turn: [-80, 20, 0] },
  { t: 0.301, at: [-0.5, -0.72, 0.72], turn: [30, -40, 0] },
  { t: 0.4, at: [-0.5, -0.72, 0.72], turn: [30, -40, 0] },
  { t: 0.6, at: [-0.02, 0.01, 0.36], turn: [2, -4, 0] },
  { t: 0.66, at: [0, 0, 0.24] },
  { t: 0.74, at: [0, 0, -0.16] },
  { t: 1, at: [0, 0, -0.16] },
];
export function fieldGunLoading(t: number) {
  return {
    open: coverAt([0.05, 0.12, 0.78, 0.86], t),
    // The layer leans back from his sight to watch the round go in.
    lean: coverAt([0.01, 0.12, 0.84, 0.97], t),
    round: poseAt(fieldGunRound, t),
    shown: t > 0.05 && t < 0.8,
    // The case that comes out has no shell in it.
    spent: t < 0.301,
  };
}
