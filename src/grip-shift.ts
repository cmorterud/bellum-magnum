// Grip shifts. Presentation only. A soldier holding a weapon still never
// holds it frozen: every few seconds a hand loosens and settles again. The
// support hand lifts a little off the fore-end, slides along it and grips
// again; the trigger hand rolls off the wrist and re-takes the grip; held at
// ease the whole weapon is hefted and rolled a few degrees as both hands
// re-seat. Aiming, the shifts are small and the weapon itself stays put, so
// the sights never leave the target.
//
// Deterministic per soldier (no RNG): a schedule of slots seeded by id, so a
// line of soldiers never shifts in step, and the same in every client.

export type GripKind = "support" | "trigger" | "heft";
export const gripRules = {
  // Seconds of holding still before the first shift.
  after: 1.2,
  // One shift per slot; slots are shorter when aiming (a tired aim settles more often).
  slot: 4.6,
  aimSlot: 3.4,
  // How long one shift takes, at ease and aiming.
  play: 1.15,
  aimPlay: 0.8,
  // Share of slots with no shift at all.
  rest: 0.2,
};

const hash = (a: number, b: number) => {
  const s = Math.sin(a * 91.7 + b * 263.3) * 43758.5453;
  return s - Math.floor(s);
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

// Offsets in the weapon's own frame (metres along +z is back toward the
// stock, +y up) and degrees.
export type GripShift = {
  kind: GripKind;
  // 0..1..0 over the shift.
  weight: number;
  // Support hand: up off the wood, then along it.
  lift: number;
  slide: number;
  // Support hand turning round the fore-end (degrees about the bore).
  turn: number;
  // Trigger hand: down and back off the grip, and the wrist's roll.
  drop: number;
  wrist: number;
  // The whole weapon: rolled about the bore and lifted (at ease only).
  roll: number;
  heft: number;
};

// `still` is seconds the weapon has been held still (no firing, moving,
// reloading or other handling). Null between shifts.
export function gripShift(id: number, still: number, aiming: boolean): GripShift | null {
  if (still < gripRules.after) return null;
  const slotLength = aiming ? gripRules.aimSlot : gripRules.slot,
    play = aiming ? gripRules.aimPlay : gripRules.play;
  const t = still - gripRules.after + hash(id, 1) * slotLength;
  const slot = Math.floor(t / slotLength);
  if (hash(id, slot * 3 + 2) < gripRules.rest) return null;
  // Within the slot the shift starts anywhere it still fits.
  const start = hash(id, slot * 3 + 5) * (slotLength - play),
    at = t - slot * slotLength - start;
  if (at < 0 || at > play) return null;
  const u = at / play;
  // Loosen, move, grip again: the hand leaves quickly, travels, and settles
  // with a slight overshoot so it reads as weight landing, not a tween.
  const weight = ease(u / 0.3) * (1 - ease((u - 0.62) / 0.38));
  const travel = Math.sin(Math.PI * clamp((u - 0.12) / 0.76));
  const settle = Math.sin(Math.PI * clamp((u - 0.7) / 0.3)) * 0.25;
  const kinds: GripKind[] = aiming ? ["support", "support", "trigger"] : ["support", "trigger", "heft", "support"];
  const kind = kinds[Math.floor(hash(id, slot * 3 + 7) * kinds.length) % kinds.length];
  const side = hash(id, slot * 3 + 11) < 0.5 ? -1 : 1,
    scale = aiming ? 0.4 : 1;
  const shift: GripShift = { kind, weight, lift: 0, slide: 0, turn: 0, drop: 0, wrist: 0, roll: 0, heft: 0 };
  if (kind === "support" || kind === "heft") {
    shift.lift = 0.014 * weight * scale;
    shift.slide = side * 0.035 * travel * scale;
    shift.turn = side * 9 * travel * scale;
  }
  if (kind === "trigger" || kind === "heft") {
    shift.drop = 0.02 * weight * scale;
    shift.wrist = -side * 14 * travel * scale;
  }
  if (kind === "heft" && !aiming) {
    shift.roll = side * 5 * travel - side * 1.2 * settle;
    shift.heft = 0.018 * travel - 0.006 * settle;
  }
  return shift;
}
