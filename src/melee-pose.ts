import type { MeleeAttack } from "./melee";

// Close combat with intent (polish A3 PR 2). Presentation only: reach, timing
// and damage stay in melee.ts. A bayonet thrust is a lunge: the body drives
// forward and down over the front foot (the planted feet bend to suit) and
// the arms punch the rifle out, then pull it back. A butt-stroke winds the
// rifle back across the body, drives the butt forward and up through the
// strike and follows through past it. The struck man flinches back from the
// blow with his rifle knocked across his chest.

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

export type MeleeBody = {
  // Pelvis: metres forward and down, body lean (degrees, + is forward here
  // and applied as -pitch), and chest twist (+ turns left).
  ahead: number;
  drop: number;
  lean: number;
  twist: number;
  // Extra rifle reach forward (metres) and turn for the butt-stroke
  // (degrees: yaw swings the butt round, pitch lifts it).
  reach: number;
  rifleYaw: number;
  riflePitch: number;
  rifleLift: number;
};
const still: MeleeBody = { ahead: 0, drop: 0, lean: 0, twist: 0, reach: 0, rifleYaw: 0, riflePitch: 0, rifleLift: 0 };

export function meleeBody(a: MeleeAttack, tick: number): MeleeBody {
  if (a.kind === "charge") return chargeBody(a, tick);
  const age = tick - a.startTick,
    hit = a.strikeTick - a.startTick,
    end = a.endTick - a.startTick;
  // Gather (draw back), drive (to the strike), hold a beat, recover.
  const gather = ease(age / Math.max(1, hit - 3)) * (1 - ease((age - (hit - 3)) / 3));
  const drive = ease((age - (hit - 3)) / 3) * (1 - ease((age - hit - 3) / Math.max(1, (end - hit) * 0.6)));
  if (a.kind === "bayonet" || a.kind === "takedown")
    return {
      ahead: -0.06 * gather + 0.3 * drive,
      drop: 0.02 * gather + 0.1 * drive,
      lean: -3 * gather + 16 * drive,
      twist: 10 * gather - 6 * drive,
      reach: -0.04 * gather + 0.05 * drive,
      rifleYaw: 0,
      riflePitch: 0,
      rifleLift: 0,
    };
  // A club: the whole body winds up behind it and turns through the blow.
  if (a.kind === "club") {
    const swing = ease((age - (hit - 3)) / 5) * (1 - ease((age - hit - 5) / Math.max(1, end - hit - 5)));
    return { ...still, ahead: 0.2 * drive, drop: 0.06 * drive, lean: -4 * gather + 13 * drive, twist: -24 * gather + 34 * swing };
  }
  // Butt-stroke: wind right, drive through, follow through left, recover.
  const through = ease((age - (hit - 3)) / 5) * (1 - ease((age - hit - 4) / Math.max(1, end - hit - 4)));
  return {
    ahead: 0.16 * drive,
    drop: 0.05 * drive,
    lean: 4 * gather + 12 * drive,
    twist: -28 * gather + 40 * through,
    reach: 0.1 * drive,
    rifleYaw: 25 * gather - 30 * through,
    riflePitch: -8 * gather + 14 * drive,
    rifleLift: 0.1 * drive,
  };
}

// The charge (bayonet plan PR 5): low and leaning into the run, left
// shoulder forward and the bayonet levelled at the hip, rear hand driving
// the butt. At the strike the whole body drives through the man, then
// recovers upright by the end.
function chargeBody(a: MeleeAttack, tick: number): MeleeBody {
  const age = tick - a.startTick;
  const set = ease(age / 8);
  const run: MeleeBody = {
    ahead: 0.08 * set,
    drop: 0.07 * set,
    lean: 15 * set,
    twist: -14 * set,
    reach: 0.03 * set,
    rifleYaw: 0,
    riflePitch: -6 * set,
    rifleLift: -0.16 * set,
  };
  if (!a.struck) return run;
  const after = tick - a.strikeTick,
    end = Math.max(1, a.endTick - a.strikeTick);
  const drive = ease(after / 3) * (1 - ease((after - 5) / 10));
  const settle = 1 - ease((after - 4) / Math.max(1, end - 4));
  return {
    ahead: run.ahead * settle + 0.22 * drive,
    drop: run.drop * settle + 0.05 * drive,
    lean: run.lean * settle + 9 * drive,
    twist: run.twist * settle + 10 * drive,
    reach: run.reach * settle + 0.04 * drive,
    rifleYaw: 0,
    riflePitch: run.riflePitch * settle,
    rifleLift: run.rifleLift * settle,
  };
}

// The struck man: rocked back half a step, chest turned away, rifle knocked
// across his body. `age` is ticks since the blow (melee stagger).
export const parryTicks = 16;
export function parryFlinch(age: number) {
  if (age < 0 || age >= parryTicks) return null;
  // Sharp onset over two ticks, slower recovery.
  const k = age < 2 ? age / 2 : Math.pow(1 - (age - 2) / (parryTicks - 2), 1.5);
  // A full step back (bayonet plan PR 5), not a nod.
  return { back: 0.38 * k, pitch: 20 * k, twist: -24 * k, roll: 7 * k, rifleRoll: 55 * k, rifleLift: 0.12 * k };
}
