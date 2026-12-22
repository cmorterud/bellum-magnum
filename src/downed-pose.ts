import { bandageProgress } from "./downed";
import type { Soldier } from "./sim-types";
import { weaponMount } from "./weapons";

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

// The pistol held out to aim, and resting at the belt.
const pistolAim: Vec3 = { x: weaponMount.x - 0.02, y: weaponMount.y - 0.08, z: weaponMount.z + 0.06 },
  pistolRest: Vec3 = { x: 0.2, y: 0.08, z: -0.4 };

const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};

// Going down wounded: the knees give, he sits back with a hand out behind him,
// then sinks onto the elbow. In ticks; the shares are where the kneel and the
// sit end.
export const downedFallRules = { ticks: 24, kneel: 0.38, sit: 0.7 };
// Dying where he lies: the arms let go, the back sinks flat and the legs slide
// out. The ragdoll takes over after `fall`.
export const limpTicks = { fall: 18, lie: 6 };
export type LowPose = "back" | "front";

type Numbers = Omit<RigPose, "hands" | "weapon" | "weaponAt" | "support">;
const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const mixPose = (a: Numbers, b: Numbers, w: number): Numbers => {
  const leg = (i: 0 | 1): LegPose => ({
    hip: mix(a.legs[i].hip, b.legs[i].hip, w),
    knee: mix(a.legs[i].knee, b.legs[i].knee, w),
    ankle: mix(a.legs[i].ankle, b.legs[i].ankle, w),
  });
  return {
    bodyY: mix(a.bodyY, b.bodyY, w),
    bodyPitch: mix(a.bodyPitch, b.bodyPitch, w),
    bodyRoll: mix(a.bodyRoll, b.bodyRoll, w),
    hipsPitch: mix(a.hipsPitch, b.hipsPitch, w),
    upperPitch: mix(a.upperPitch, b.upperPitch, w),
    upperTwist: mix(a.upperTwist, b.upperTwist, w),
    legs: [leg(0), leg(1)],
    weaponPitch: mix(a.weaponPitch, b.weaponPitch, w),
  };
};
const mixHand = (a: Vec3, b: Vec3, w: number): Vec3 => ({ x: mix(a.x, b.x, w), y: mix(a.y, b.y, w), z: mix(a.z, b.z, w) });

// How far through each part of the fall `t` (0..1) is: dropping to the knees,
// tipping back off them ever faster, and easing onto the ground.
function fallStages(t: number) {
  const { kneel, sit } = downedFallRules;
  const tip = Math.max(0, Math.min(1, (t - kneel) / (sit - kneel))),
    rest = Math.max(0, Math.min(1, (t - sit) / (1 - sit)));
  return { kneel: ease(t / kneel), tip: tip * tip, rest: 1 - (1 - rest) * (1 - rest) };
}
/** 0 on the feet to 1 on the ground: the eye's drop, with the body's. */
export function downedFallDrop(age: number) {
  const s = fallStages(Math.max(0, Math.min(1, age / downedFallRules.ticks)));
  return 0.42 * s.kneel + 0.43 * s.tip + 0.15 * s.rest;
}

// The shape at `age` ticks into the fall, ending in `down`. `back` is how far
// the round drove him backwards (-1 shot from behind .. 1 from in front).
function fallingPose(down: RigPose, age: number, back: number, side: number): RigPose {
  const s = fallStages(Math.max(0, Math.min(1, age / downedFallRules.ticks)));
  const standing: Numbers = {
    bodyY: 0.94,
    bodyPitch: 0,
    bodyRoll: 0,
    hipsPitch: 0,
    upperPitch: 0,
    upperTwist: 0,
    legs: [
      { hip: 0, knee: 0, ankle: 0 },
      { hip: 0, knee: 0, ankle: 0 },
    ],
    weaponPitch: -30,
  };
  const pitch = -6 + 10 * back;
  const kneeling: Numbers = {
    ...standing,
    bodyY: 0.52,
    bodyPitch: pitch,
    bodyRoll: -side * 6,
    upperPitch: -24 + 8 * back,
    upperTwist: side * 14,
    legs: [
      { hip: 14 - pitch, knee: -106, ankle: 40 },
      { hip: 2 - pitch, knee: -98, ankle: 42 },
    ],
    weaponPitch: -45,
  };
  const sitting: Numbers = {
    ...standing,
    bodyY: 0.25,
    bodyPitch: 34,
    bodyRoll: side * 13,
    upperPitch: -20,
    upperTwist: side * 12,
    legs: [
      { hip: 72, knee: -98, ankle: 22 },
      { hip: 48, knee: -52, ankle: 16 },
    ],
    weaponPitch: -30,
  };
  const pose = mixPose(mixPose(mixPose(standing, kneeling, s.kneel), sitting, s.tip), down, s.rest);
  // The left hand clutches the wound, goes out behind to take his weight as
  // he sits, and comes back to the wound; the right keeps the pistol.
  const clutch = { x: -0.04, y: 0.08, z: -0.2 },
    brace = { x: -0.44, y: -0.06, z: 0.3 },
    loose = { x: 0.26, y: -0.08, z: -0.36 };
  const left = down.hands[0];
  return {
    ...pose,
    hands: [mixHand(mixHand(clutch, brace, s.tip), left ?? clutch, s.rest), null],
    weaponAt: mixHand(loose, down.weaponAt ?? pistolAim, s.rest),
    weapon: down.weapon,
  };
}

// The dead man's shape on the ground, limp: on his back with the arms fallen
// open, or face down where he lay prone.
export function limpPose(low: LowPose, side: number): RigPose {
  if (low === "front")
    return {
      bodyY: 0.2,
      bodyZ: 0.5,
      bodyPitch: -88,
      bodyRoll: side * 4,
      hipsPitch: 0,
      upperPitch: 0,
      upperTwist: side * 8,
      legs: [
        { hip: -2, knee: -8, ankle: 58 },
        { hip: 1, knee: -3, ankle: 62 },
      ],
      hands: [
        { x: -0.42, y: 0.62, z: -0.1 },
        { x: 0.5, y: 0.22, z: -0.08 },
      ],
      weapon: "ground",
      weaponPitch: 0,
    };
  return {
    bodyY: 0.24,
    bodyPitch: 82,
    bodyRoll: side * 4,
    hipsPitch: 0,
    upperPitch: -3,
    upperTwist: side * 4,
    legs: [
      { hip: 12, knee: -20, ankle: -28 },
      { hip: 2, knee: -6, ankle: -34 },
    ],
    hands: [
      { x: -0.54, y: 0.02, z: 0.2 },
      { x: 0.5, y: -0.12, z: 0.16 },
    ],
    weapon: "ground",
    weaponPitch: 0,
  };
}
// How far each part of him has let go, `age` ticks after he died: a last
// breath, the arms first, then the back, and the legs last.
export function limpWeights(age: number) {
  const t = Math.max(0, Math.min(1, age / limpTicks.fall)),
    sink = Math.max(0, Math.min(1, (t - 0.12) / 0.68));
  return {
    breath: t < 0.4 ? Math.sin((t / 0.4) * Math.PI) : 0,
    arms: ease(t / 0.6),
    body: sink ** 1.7,
    legs: ease((t - 0.25) / 0.75),
    fallen: age >= limpTicks.fall,
    lying: age >= limpTicks.fall + limpTicks.lie,
  };
}

// Lying on the back, propped up on the near elbow, one knee drawn up, the
// pistol pointed past the feet (where the soldier faces). Crawling, the legs
// push in turn. Until downedFallRules.ticks he is still going down; `back` is
// the way the round drove him, and `turning` a prone man rolling over instead.
export function downedPose(
  p: Pick<Soldier, "downed" | "pitch" | "command" | "lastShotAt" | "id">,
  tick: number,
  crawl: number,
  dragged: boolean,
  stretcher?: number,
  back = 0,
  turning = false,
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
  const since = p.downed ? tick - p.downed.since : downedFallRules.ticks;
  const recline = 62;
  const push = Math.sin(crawl),
    pushB = Math.sin(crawl + Math.PI);
  const ready = !dragged && (p.command.aim || p.command.fire || tick - p.lastShotAt < 45);
  const side = p.id % 2 ? 1 : -1;
  const breathe = Math.sin((tick / 30) * Math.PI * 2 * 0.55) * 1.5;
  const down: RigPose = {
    bodyY: 0.16,
    bodyPitch: recline,
    bodyRoll: side * 8,
    hipsPitch: 0,
    upperPitch: -16 + breathe - (ready ? 10 : 0) - (dragged ? -12 : 0),
    upperTwist: side * 6,
    legs: [
      { hip: dragged ? 26 : 58 + 10 * push, knee: dragged ? -6 : -78 - 12 * push, ankle: 18 },
      { hip: dragged ? 22 : 30 + 8 * pushB, knee: dragged ? -4 : -10 - 18 * Math.max(0, pushB), ankle: 10 },
    ],
    // Dragged, the arms hang loose overhead; otherwise the left hand
    // presses the wound and the right holds the pistol.
    hands: dragged
      ? [
          { x: -0.32, y: 0.7, z: 0.18 },
          { x: 0.34, y: 0.68, z: 0.2 },
        ]
      : [{ x: -0.04, y: 0.08, z: -0.2 }, null],
    weapon: dragged ? "ground" : "aim",
    weaponAt: ready ? pistolAim : pistolRest,
    weaponPitch: -(recline - 16) * (ready ? 1 : 0.6) + (ready ? (p.pitch * 180) / Math.PI : -20),
  };
  return since < downedFallRules.ticks && !dragged && !turning ? fallingPose(down, since, back, side) : down;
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
