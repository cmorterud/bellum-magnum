// The iron trooper's plate: what it does to the man wearing it and to what
// hits him. A steel breastplate, greaves and a brow plate, and a machine gun
// fired from the hip. Who wears one, and when, is src/iron-trooper.ts.
//
// Rounds have to shoot the plate away before they reach him. A blast shakes
// him harder than a round does, an anti-tank round goes nearly through, and
// flame, gas and a blade in the back pay the plate no heed at all.
import type { Command } from "./command";
import type { DamageDetails } from "./combat-history";
import type { Vec } from "./engine/vec";
import type { Soldier } from "./sim-types";
import { weaponStats } from "./weapon-stats";

export const ironRules = {
  // On top of his own hundred.
  plate: 240,
  // Metres a second, at best.
  walk: 3.1,
  // What the plate loses to each point of damage, by what did it.
  bullet: 0.4,
  antiTank: 2.5,
  blast: 1.6,
  blade: 0.6,
  // A blade from within this angle of straight behind finds the straps (radians).
  back: 1.1,
  // The hip cone, moving or not, and how much of the gun's kick he feels.
  cone: 0.028,
  kick: 0.35,
};
export const armoured = (p: { plate?: number; hp?: number }) => (p.plate ?? 0) > 0 && (p.hp ?? 0) > 0;

/** In plate a man walks: no sprint, no crouch, no lying down, and no sights to the eye. */
export function ironCommand(p: Pick<Soldier, "plate" | "hp">, c: Command) {
  if (armoured(p)) c.sprint = c.crouch = c.prone = c.aim = false;
}

const antiTank = new Set(weaponStats.filter((w) => w.role === "antiTank").map((w) => w.name));
const through = new Set(["flame", "burn", "gas", "fall", "redeploy", "collapse"]);

/** Takes a blow on the plate; returns what is left of it for the man. */
export function strikePlate(p: Pick<Soldier, "plate" | "hp" | "x" | "z" | "yaw">, amount: number, how: DamageDetails | undefined): number {
  if (!armoured(p)) return amount;
  const kind = how?.kind ?? "bullet";
  if (through.has(kind) || (kind === "melee" && how?.from && behind(p, how.from))) return amount;
  const share =
    kind === "melee"
      ? ironRules.blade
      : kind !== "bullet"
        ? ironRules.blast
        : antiTank.has(how?.weapon ?? "")
          ? ironRules.antiTank
          : ironRules.bullet;
  const cost = amount * share,
    held = Math.min(p.plate!, cost);
  p.plate = p.plate! - held;
  return (cost - held) / share;
}

/** Whether `at` is at his back. */
export function behind(p: Pick<Soldier, "x" | "z" | "yaw">, at: Vec, angle = ironRules.back) {
  const dx = at.x - p.x,
    dz = at.z - p.z,
    l = Math.hypot(dx, dz);
  return l > 0.01 && (-Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / l > Math.cos(angle);
}
