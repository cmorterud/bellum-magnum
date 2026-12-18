import { bandageProgress } from "./downed";
import type { Soldier } from "./sim-types";

// Presentation only: the shape of a downed soldier, a soldier dragging one,
// and one kneeling to bandage. Angles in degrees on the soldier rig
// (rendering.ts createSoldier): the body joint sits at the hips, +x pitch
// leans back, a positive hip angle swings the thigh forward, a negative knee
// folds the shin back. Hand targets are in the upper body's space, forward -z.
export type Vec3 = { x: number; y: number; z: number };
export interface RigPose {
  // Height of the hip joint above the feet's ground.
  bodyY: number;
  // Hips behind the root (+z), for a body laid out flat (src/prone-pose.ts).
  bodyZ?: number;
  bodyPitch: number;
  bodyRoll: number;
  // Counter-rotation of the hips, to keep a stooping rescuer's legs upright.
  hipsPitch: number;
  upperPitch: number;
  upperTwist: number;
  legs: [LegPose, LegPose];
  // Hand targets (left, right); null leaves the arm to the weapon.
  hands: [Vec3 | null, Vec3 | null];
  // Where the weapon goes: "aim" (pistol held out, levelled), "slung" (on the back).
  weapon: "aim" | "slung" | "ground";
  // Pitch to level the weapon against the lean.
  weaponPitch: number;
  // Where an aimed weapon sits in the upper body's space (default: the pistol hold).
  weaponAt?: Vec3;
  // The left hand goes to the weapon's fore-end.
  support?: boolean;
}
export interface LegPose {
  hip: number;
  knee: number;
  ankle: number;
}

const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};

// Lying on the back, propped up on the near elbow, one knee drawn up, the
// pistol pointed past the feet (where the soldier faces). Crawling, the legs
// push in turn. `fall` eases the drop in over the first half second.
export function downedPose(
  p: Pick<Soldier, "downed" | "pitch" | "command" | "lastShotAt" | "id">,
  tick: number,
  crawl: number,
  dragged: boolean,
  stretcher?: number,
): RigPose {
  // On a stretcher: flat on the back on the canvas, hands on the chest.
  if (stretcher !== undefined)
    return {
      bodyY: stretcher + 0.14,
      bodyPitch: 88,
      bodyRoll: 0,
      hipsPitch: 0,
      upperPitch: -8,
      upperTwist: 0,
      legs: [
        { hip: 0, knee: -4, ankle: -60 },
        { hip: -2, knee: -8, ankle: -60 },
      ],
      hands: [
        { x: -0.08, y: 0.18, z: -0.22 },
        { x: 0.1, y: 0.12, z: -0.22 },
      ],
      weapon: "ground",
      weaponPitch: 0,
    };
  const since = p.downed ? tick - p.downed.since : 30;
  const fall = ease(since / 14);
  const recline = 62 * fall;
  const push = Math.sin(crawl),
    pushB = Math.sin(crawl + Math.PI);
  const ready = !dragged && (p.command.aim || p.command.fire || tick - p.lastShotAt < 45);
  const side = p.id % 2 ? 1 : -1;
  const breathe = Math.sin((tick / 30) * Math.PI * 2 * 0.55) * 1.5;
  return {
    bodyY: 0.94 - 0.78 * fall,
    bodyPitch: recline,
    bodyRoll: side * 8 * fall,
    hipsPitch: 0,
    upperPitch: (-16 + breathe) * fall - (ready ? 10 : 0) - (dragged ? -12 : 0),
    upperTwist: side * 6 * fall,
    legs: [
      { hip: (dragged ? 26 : 58 + 10 * push) * fall, knee: (dragged ? -6 : -78 - 12 * push) * fall, ankle: 18 * fall },
      { hip: (dragged ? 22 : 30 + 8 * pushB) * fall, knee: (dragged ? -4 : -10 - 18 * Math.max(0, pushB)) * fall, ankle: 10 * fall },
    ],
    // Dragged, the arms hang loose overhead; otherwise the left hand
    // presses the wound and the right holds the pistol.
    hands: dragged
      ? [
          { x: -0.32, y: 0.7, z: 0.18 },
          { x: 0.34, y: 0.68, z: 0.2 },
        ]
      : [{ x: -0.04, y: 0.08, z: -0.2 }, ready ? null : { x: 0.2, y: 0.05, z: -0.28 }],
    weapon: dragged ? "ground" : "aim",
    weaponPitch: -(recline - 16) * (ready ? 1 : 0.6) + (ready ? (p.pitch * 180) / Math.PI : -20),
  };
}

// A stretcher bearer: upright, arms down holding the poles, the front man's
// hands behind him and the back man's in front.
export function bearerPose(front: boolean): RigPose {
  const z = front ? 0.22 : -0.28;
  return {
    bodyY: 0.94,
    bodyPitch: front ? 4 : -4,
    bodyRoll: 0,
    hipsPitch: front ? -4 : 4,
    upperPitch: front ? 0 : -6,
    upperTwist: 0,
    legs: [
      { hip: 0, knee: 0, ankle: 0 },
      { hip: 0, knee: 0, ankle: 0 },
    ],
    hands: [
      { x: -0.3, y: -0.35, z },
      { x: 0.3, y: -0.35, z },
    ],
    weapon: "slung",
    weaponPitch: 0,
  };
}
// Height of the stretcher's canvas while carried, above the ground.
export const stretcherHeight = 0.62;

// Dragging: stooped and backing away, both hands on the casualty's shoulder
// straps. Bandaging: kneeling over them, hands working at the wound.
export function rescuerPose(p: Pick<Soldier, "tending">, tick: number): RigPose | null {
  const t = p.tending;
  if (!t) return null;
  const into = ease((tick - t.since) / 9);
  if (t.dragging) {
    const heave = Math.sin((tick / 30) * Math.PI * 2 * 1.4);
    return {
      bodyY: 0.94 - 0.1 * into,
      bodyPitch: -38 * into,
      bodyRoll: 0,
      hipsPitch: 38 * into,
      upperPitch: (-22 + 4 * heave) * into,
      upperTwist: 0,
      legs: [
        { hip: 0, knee: 0, ankle: 0 },
        { hip: 0, knee: 0, ankle: 0 },
      ],
      hands: [
        { x: -0.17, y: -0.12, z: -0.62 },
        { x: 0.17, y: -0.12, z: -0.62 },
      ],
      weapon: "slung",
      weaponPitch: 0,
    };
  }
  const work = bandageProgress(p);
  // Winding the dressing round: the hands circle each other.
  const turn = (tick / 30) * Math.PI * 2 * 1.1;
  const wind = { x: Math.cos(turn) * 0.07, y: Math.sin(turn) * 0.05 };
  return {
    bodyY: 0.94 - 0.42 * into,
    bodyPitch: -16 * into,
    bodyRoll: 0,
    hipsPitch: 0,
    upperPitch: (-30 - 6 * Math.sin(work * Math.PI)) * into,
    upperTwist: 0,
    legs: [
      { hip: 92 * into, knee: -98 * into, ankle: 8 * into },
      { hip: 8 * into, knee: -112 * into, ankle: 52 * into },
    ],
    hands: [
      { x: -0.1 + wind.x, y: -0.18 + wind.y, z: -0.5 },
      { x: 0.1 - wind.x, y: -0.18 - wind.y, z: -0.52 },
    ],
    weapon: "slung",
    weaponPitch: 0,
  };
}
