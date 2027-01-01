import type { Soldier } from "./sim-types";
import { lightScopeRules } from "./class-mastery";
import { heldFitting, weaponProfile } from "./weapons";
import { weaponDesign } from "./weapon-design";
import { lmgRules } from "./lmg-rules";
export const switchRules = { lowerTicks: 4, readyTicks: 9 };
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
export function switchPose(p: Pick<Soldier, "weaponChange" | "hp">, tick: number) {
  const change = p.hp > 0 ? p.weaponChange : undefined,
    age = change ? tick - change.tick : Infinity;
  const active = age >= 0 && age < switchRules.readyTicks;
  return {
    active,
    old: active && age < switchRules.lowerTicks,
    lower: !active
      ? 0
      : age < switchRules.lowerTicks
        ? (change!.startLower ?? 0) + (1 - (change!.startLower ?? 0)) * smooth(age / switchRules.lowerTicks)
        : 1 - smooth((age - switchRules.lowerTicks) / (switchRules.readyTicks - switchRules.lowerTicks)),
  };
}
export function visualWeapon(p: Soldier, tick: number): Soldier {
  return switchPose(p, tick).old
    ? { ...p, weapon: p.weaponChange!.from, weaponId: p.weaponChange!.fromId, equippedSlot: p.weaponChange!.fromSlot }
    : p;
}
export function beginWeaponChange(p: Soldier, tick: number) {
  const pose = switchPose(p, tick),
    visible = visualWeapon(p, tick);
  p.weaponChange = { tick, from: visible.weapon, fromId: visible.weaponId, fromSlot: visible.equippedSlot, startLower: pose.lower };
}
export function reloadCue(p: Soldier, tick: number) {
  const design = weaponDesign(p);
  if (!design || !p.reloadAt || p.hp <= 0) return null;
  const duration = weaponProfile(p).reloadTicks;
  const crossed = (fraction: number) => p.reloadAt - tick === duration - Math.round(fraction * duration);
  if (design.reload === "shells") return crossed(0.62) ? "cartridges" : null;
  if (design.reload === "clip" || design.reload === "tube") return null;
  if (design.reload === "revolver")
    return crossed(0.14) ? "cylinderOpen" : crossed(0.5) ? "cartridges" : crossed(0.88) ? "cylinderClose" : null;
  if (design.reload === "strip") return crossed(0.12) ? "boltOpen" : crossed(0.56) ? "cartridges" : crossed(0.88) ? "rack" : null;
  return crossed(0.2) ? "magazineOut" : crossed(0.68) ? "magazineIn" : crossed(0.85) ? "rack" : null;
}

/** How long a telescope takes to come up to the eye. */
export const scopeAimTicks = (p: Pick<Soldier, "mastery"> & Partial<Soldier>) =>
  (p.mastery === "lightScope" ? lightScopeRules.aimTicks : 15) + raiseMore(p);
/** What is fitted to a gun can make it slower to bring up (src/gun-fittings.ts). */
const raiseMore = ({ weapon, ...p }: Partial<Soldier>) => (p.fitting && weapon && heldFitting({ weapon, ...p })?.raise) || 0;

// The simulation and renderer share the same timed shoulder pose, so a round
// leaves the visible barrel during the raise instead of snapping to an ADS origin.
export function aimBlend(p: Pick<Soldier, "aimMotion" | "command">, tick: number) {
  const m = p.aimMotion;
  return m ? m.from + (m.to - m.from) * smooth((tick - m.tick) / m.duration) : p.command.aim ? 1 : 0;
}
export function updateAimMotion(p: Soldier, tick: number) {
  const target =
    p.command.aim && !p.gasMask?.worn && !p.reloadAt && !p.mantle && !p.melee && tick >= p.throwUntil && !switchPose(p, tick).active
      ? 1
      : 0;
  if (!p.aimMotion || p.aimMotion.to !== target) {
    const current = p.aimMotion ? aimBlend(p, tick) : 0;
    p.aimMotion = {
      tick,
      from: current,
      to: target,
      duration:
        target && p.loadout === "marksman" && p.weapon === "serviceRifle"
          ? scopeAimTicks(p)
          : target && p.weapon === "machineGun"
            ? lmgRules.raiseTicks + raiseMore(p)
            : 6 + (target ? raiseMore(p) : 0),
    };
    p.aimSince = target ? tick : -1;
  }
}
