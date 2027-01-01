import type { HitZone } from "./weapon-stats";

// Body cues for being hit. The simulation records each hit a soldier survives
// (where, from which way) and the wounds it leaves; everything else here is
// presentation: a flinch away from the round, a heavier stumble for the body,
// a buckle for the legs, a knock-back crouch for anyone a blast leaves
// standing, and under woundRules.hp a wounded posture: a hand pressed to the
// wound, a limp and a hunch. Wounds show as dark patches on the uniform, with
// no blood (Cody's gore rule, 2026-12-05). Camera, collider and sight ray are
// never moved: the pose is cosmetic, like combatReactionPose.

export type HitRecord = {
  tick: number;
  zone: HitZone | "blast";
  // Which side of the body the round struck (+1 right, -1 left) and whether it
  // came from in front.
  side: number;
  front: boolean;
  strength: number;
};
export type WoundMark = { zone: HitZone; side: number; front: boolean };

export const woundRules = {
  // Below this much health a soldier moves as a wounded man.
  hp: 35,
  // The most dark patches one uniform shows.
  marks: 3,
};

// The yaw the soldier faces, in the game's convention: forward is
// (sin yaw, -cos yaw), right is (cos yaw, sin yaw).
type Body = {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  tick?: number;
  lastHit?: HitRecord | null;
  woundMarks?: WoundMark[];
  id: number;
};
type Point = { x: number; y?: number; z: number };

/** Which side of him was struck, and whether from in front. */
export function struckSide(p: Pick<Body, "x" | "z" | "yaw">, zone: HitRecord["zone"], from: Point, at: Point) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  const dx = from.x - p.x,
    dz = from.z - p.z;
  // Struck side: where the round hit (or, for a blast, the side facing it).
  const lateral = zone === "blast" ? dx * c + dz * s : (at.x - p.x) * c + (at.z - p.z) * s;
  return { side: lateral >= 0 ? 1 : -1, front: dx * s - dz * c >= 0 };
}
export function recordHit(p: Body, tick: number, zone: HitRecord["zone"], from: Point, at: Point, strength = 1) {
  const { side, front } = struckSide(p, zone, from, at);
  p.lastHit = { tick, zone, side, front, strength: Math.max(0, Math.min(1, strength)) };
  // A blast's splinters leave their mark low on the side facing it.
  const mark: WoundMark = { zone: zone === "blast" ? ((tick + p.id) % 2 ? "legs" : "stomach") : zone, side, front };
  // Heads are drawn with the face; a graze there leaves no patch.
  if (mark.zone === "head") return;
  const marks = (p.woundMarks ??= []);
  const same = marks.findIndex((m) => m.zone === mark.zone && m.side === mark.side);
  if (same >= 0) marks.splice(same, 1);
  marks.push(mark);
  if (marks.length > woundRules.marks) marks.shift();
}

// Degrees and metres to add to the pose this frame. `twist` turns the chest
// away from the struck side; `pitch` leans the whole body away from the shot
// (positive is back, as the rig's body pitch); `roll` sags to the struck side.
export type Flinch = { twist: number; pitch: number; roll: number; drop: number; upper: number };
const none: Flinch = { twist: 0, pitch: 0, roll: 0, drop: 0, upper: 0 };
export const flinchTicks = { arms: 8, head: 8, chest: 14, stomach: 14, legs: 12, blast: 20 } as const;
export function hitFlinch(hit: HitRecord | null | undefined, tick: number): Flinch {
  if (!hit) return none;
  const age = tick - hit.tick,
    duration = flinchTicks[hit.zone];
  if (age < 0 || age >= duration) return none;
  // A sharp onset over two ticks, then a slower recovery.
  const t = age < 2 ? age / 2 : Math.pow(1 - (age - 2) / (duration - 2), 1.6);
  const away = hit.front ? 1 : -1,
    k = t * hit.strength;
  switch (hit.zone) {
    case "arms":
      return { twist: -hit.side * 22 * k, pitch: away * 3 * k, roll: 0, drop: 0, upper: 0 };
    case "head":
      return { twist: -hit.side * 10 * k, pitch: away * 4 * k, roll: 0, drop: 0.02 * k, upper: away * 14 * k };
    // The body: a stumble, doubled over a stomach wound.
    case "chest":
      return { twist: -hit.side * 16 * k, pitch: away * 11 * k, roll: hit.side * 3 * k, drop: 0.05 * k, upper: away * 6 * k };
    case "stomach":
      return { twist: -hit.side * 12 * k, pitch: away * 6 * k, roll: hit.side * 3 * k, drop: 0.07 * k, upper: -16 * k };
    // The leg gives: the body drops and sags toward it.
    case "legs":
      return { twist: -hit.side * 6 * k, pitch: -4 * k, roll: hit.side * 9 * k, drop: 0.11 * k, upper: -5 * k };
    // Thrown back and down into a crouch, away from the burst.
    case "blast":
      return { twist: -hit.side * 10 * k, pitch: away * 16 * k, roll: hit.side * 6 * k, drop: 0.22 * k, upper: -10 * k };
  }
}

/** How long a man hit at a run takes to find his stride again. */
export const stumbleTicks = 22;
/** Hit at a run he trips: pitched on over the leg that gave, lower for a step or two, and up again. He loses no speed. */
export function hitStumble(hit: HitRecord, tick: number): Flinch {
  const age = tick - hit.tick;
  if (age < 0 || age >= stumbleTicks) return none;
  const t = age < 5 ? Math.sin((age / 5) * (Math.PI / 2)) : Math.pow(1 - (age - 5) / (stumbleTicks - 5), 1.4),
    k = t * (0.55 + 0.45 * hit.strength) * (hit.zone === "arms" ? 0.55 : hit.zone === "head" ? 0.75 : 1);
  return { twist: -hit.side * 20 * k, pitch: -15 * k, roll: hit.side * 11 * k, drop: 0.15 * k, upper: -13 * k };
}

// How badly the soldier is hurt (0 above woundRules.hp, rising to 1 near
// death), which side the wound is on, where the hand goes and which leg limps.
export type WoundedPosture = { weight: number; side: number; zone: HitZone | null; limp: number };
export function woundedPosture(p: Pick<Body, "hp" | "woundMarks">): WoundedPosture {
  if (p.hp <= 0 || p.hp >= woundRules.hp) return { weight: 0, side: 0, zone: null, limp: 0 };
  const weight = Math.min(1, 0.45 + (0.55 * (woundRules.hp - p.hp)) / (woundRules.hp - 5));
  const marks = p.woundMarks ?? [];
  // The hand goes to the worst body wound; a leg wound makes that leg limp.
  const body = [...marks].reverse().find((m) => m.zone === "chest" || m.zone === "stomach") ?? marks.at(-1);
  const leg = [...marks].reverse().find((m) => m.zone === "legs");
  return { weight, side: body?.side ?? 1, zone: body?.zone ?? null, limp: leg ? leg.side : 0 };
}

// Where a wound mark sits on the model: the joint it is drawn on and its
// place in that joint's space (metres; the model's front is -z).
export function markPlacement(mark: WoundMark): { joint: "upper" | "leg"; x: number; y: number; z: number; roll: number } {
  // A rifle round goes through: the front of the tunic shows it either way
  // (the back is under the pack). A leg shows it on the side it came from.
  const face = mark.zone === "legs" && !mark.front ? 1 : -1;
  switch (mark.zone) {
    case "chest":
      return { joint: "upper", x: mark.side * 0.1, y: 0.34, z: -0.2, roll: mark.side * 12 };
    case "stomach":
      return { joint: "upper", x: mark.side * 0.1, y: 0.2, z: -0.205, roll: -mark.side * 8 };
    case "arms":
      return { joint: "upper", x: mark.side * 0.285, y: 0.36, z: -0.04, roll: 0 };
    case "head":
      return { joint: "upper", x: mark.side * 0.1, y: 0.45, z: -0.19, roll: 0 };
    case "legs":
      return { joint: "leg", x: 0, y: -0.2, z: face * 0.125, roll: 0 };
  }
}
