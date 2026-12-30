// Class mastery: for each class a choice that changes how it plays. Every
// choice gains one thing and gives up another, so none is simply better, and
// it is earned by doing the class's own work (src/mastery-deeds.ts), never by
// score. A player carries at most one for each class, and it comes with a new
// life, as a class does. Bots keep the standard kit.
//
// A soldier has two fields: `masteries`, what his player has picked, and
// `mastery`, the one this life carries. Only what the rules need is here; the
// words are in src/mastery-words.ts and the saved progress in src/mastery-record.ts.
import type { Loadout } from "./loadouts";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import type { Soldier } from "./sim-types";
import { classOfLoadout, grenadesFor, standardSupply, type SoldierClass } from "./soldier-classes";

export type MasteryId = "bomber" | "smokeMan" | "lightScope" | "supplyMan" | "smokeBearer" | "bigCharge";

export interface MasteryRules {
  soldierClass: SoldierClass;
  /** The kits it comes with, where not all of its class's. */
  kits?: readonly Loadout[];
  /** How many of its deeds earn it. */
  need: number;
  grenades?: number;
  smokes?: number;
  /** Without rifle grenades. */
  noRifleGrenades?: true;
  /** The share of the main gun's spare rounds he carries. */
  reserve?: number;
}
export const masteryRules: Record<MasteryId, MasteryRules> = {
  bomber: { soldierClass: "rifleman", need: 3, grenades: 7, noRifleGrenades: true },
  smokeMan: { soldierClass: "assault", need: 2, smokes: 3, grenades: 1 },
  lightScope: { soldierClass: "sniper", kits: ["marksman"], need: 5 },
  supplyMan: { soldierClass: "gunner", kits: ["support"], need: 10, reserve: 2 / 3 },
  smokeBearer: { soldierClass: "medic", need: 3, smokes: 3, grenades: 0, reserve: 0.5 },
  bigCharge: { soldierClass: "sapper", need: 5, grenades: 1 },
};
export const masteryIds = Object.keys(masteryRules) as MasteryId[];

/** The light scope: half the zoom (src/player-view.ts), up in about half the time, no glint, and no kill with one hit to the stomach. */
export const lightScopeRules = { aimTicks: 8, stomachDamage: 65 };
/** The supply man's box reaches this far (metres), against the 8 of any gunner's. */
export const supplyReach = 16;

export const isMastery = (id: unknown): id is MasteryId => masteryIds.includes(id as MasteryId);
/** What was sent as somebody's picks: known ones only, one for each class. Undefined when it is no list. */
export function readMasteries(value: unknown): MasteryId[] | undefined {
  if (!Array.isArray(value) || value.length > masteryIds.length) return undefined;
  const picked = new Map<SoldierClass, MasteryId>();
  for (const id of value) if (isMastery(id)) picked.set(masteryRules[id].soldierClass, id);
  return [...picked.values()];
}
export const samePicks = (a: readonly MasteryId[] = [], b: readonly MasteryId[] = []) =>
  a.length === b.length && a.every((id) => b.includes(id));

export const fitsKit = (id: MasteryId, loadout: Loadout) =>
  masteryRules[id].soldierClass === classOfLoadout[loadout] && (masteryRules[id].kits?.includes(loadout) ?? true);
export const masteryFor = (picked: readonly MasteryId[] | undefined, loadout: Loadout) => picked?.find((id) => fitsKit(id, loadout));

/** Co-op missions and the Training Grounds hand out their own kit. */
export const masteryOffered = (map: MapDefinition) => !map.mission && !mapTraits(map).practice && !mapTraits(map).testRange;

type Kitted = Pick<Soldier, "loadout" | "mastery">;
const rulesOf = (p: Kitted): Partial<MasteryRules> => (p.mastery ? masteryRules[p.mastery] : {});

/** What he starts a life with, and the most an ammunition box fills him up to. */
export const grenadesCarried = (p: Kitted) => rulesOf(p).grenades ?? grenadesFor(p.loadout);
export const smokesCarried = (p: Kitted) => rulesOf(p).smokes ?? standardSupply.smokes;
export const rifleGrenadesCarried = (p: Kitted) =>
  classOfLoadout[p.loadout ?? "rifleman"] === "rifleman" && !rulesOf(p).noRifleGrenades ? standardSupply.rifleGrenades : 0;
/** Spare rounds for the gun in his hands; the sidearm always has all of its own. */
export const reserveCarried = (p: Kitted & Pick<Soldier, "equippedSlot">, full: number) =>
  p.equippedSlot === "sidearm" ? full : Math.floor(full * (rulesOf(p).reserve ?? 1));

/** What an engineer has to build with each life (src/engineer-works.ts). */
export const suppliesCarried = (p: Kitted) => (classOfLoadout[p.loadout ?? "rifleman"] === "sapper" ? 4 : 0);

/** Fills him up for a new life, all but the magazine. */
export function supply(p: Soldier) {
  p.grenades = grenadesCarried(p);
  p.rifleGrenades = rifleGrenadesCarried(p);
  p.smokes = smokesCarried(p);
  p.supplies = suppliesCarried(p) || undefined;
}
