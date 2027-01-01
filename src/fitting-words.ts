// What the menus, the battle and the results say about gun fittings (src/gun-fittings.ts).
import { fittingRules, type FittingId, type FittingRules, type GunType } from "./gun-fittings";

export const gunTypeWords: Record<GunType, { name: string; many: string }> = {
  boltAction: { name: "Bolt-action rifle", many: "bolt-action rifles" },
  selfLoader: { name: "Semi-automatic rifle", many: "semi-automatic rifles" },
  scopedRifle: { name: "Scoped rifle", many: "scoped rifles" },
  lightGun: { name: "Light machine gun", many: "light machine guns" },
};
export const fittingNames: Record<FittingId, string> = {
  sling: "Sling",
  bigMagazine: "Big magazine",
  closeSight: "Magnifying sight",
};
const longer = (times: number) => (times === 2 ? "twice as long" : "half again as long");
export function fittingWords(type: GunType, id: FittingId): { name: string; gain: string; cost: string } {
  const rules: FittingRules = fittingRules[type][id] ?? {},
    slow = type === "boltAction" || type === "selfLoader" ? "Takes twice as long to aim" : "Slower to aim";
  const name = fittingNames[id];
  if (id === "sling") return { name, gain: "You run a little faster", cost: slow };
  if (id === "closeSight") return { name, gain: "Enemies look half again as big when you aim", cost: slow };
  return {
    name,
    gain: rules.magazine === 2 ? "Twice the shots before you reload" : "Half again as many shots before you reload",
    cost: `Reloading takes ${longer(rules.reload ?? 1)}`,
  };
}
