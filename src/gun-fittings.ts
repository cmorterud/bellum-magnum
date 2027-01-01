// Gun fittings: what a player can fit to the gun he has used enough. Each gives
// one thing and takes another, so none is simply better, and each is earned by
// kills with that type of gun (src/fitting-record.ts), never by score. One is
// fitted to a type of gun at a time, and it comes with a new life. Bots,
// missions and training have the plain guns.
//
// The type counts, not the gun: a Gewehr 98 and an SMLE are both bolt-action
// rifles, or a player who changes sides would start over.
//
// A soldier's picks travel with his class choices (`masteries`), and
// `Soldier.fitting` is the one on the gun this life brought. A gun taken from
// the ground is plain. The words are in src/fitting-words.ts.
import type { WeaponRole, WeaponStats } from "./weapon-stats";

export type GunType = "boltAction" | "selfLoader" | "scopedRifle" | "lightGun";
export type FittingId = "sling" | "bigMagazine" | "closeSight";
export type GunPick = `${GunType}:${FittingId}`;

const typeOfRole: Partial<Record<WeaponRole, GunType>> = {
  rifle: "boltAction",
  carbine: "boltAction",
  semiAuto: "selfLoader",
  scoped: "scopedRifle",
  machineGun: "lightGun",
};
export const gunTypeOf = (stats: Pick<WeaponStats, "role"> | undefined) => stats && typeOfRole[stats.role];

export interface FittingRules {
  /** Ticks more until the gun is at the eye: a plain rifle takes 6, a scope 15, a light machine gun 12. */
  raise?: number;
  /** Times as fast at a run. */
  run?: number;
  /** Times the rounds in a full magazine. */
  magazine?: number;
  /** Times as long to reload. */
  reload?: number;
  /** Times as near down the sights as without it. */
  zoom?: number;
}
const sling: FittingRules = { run: 1.07, raise: 6 };
export const fittingRules: Record<GunType, Partial<Record<FittingId, FittingRules & { need: number }>>> = {
  boltAction: {
    sling: { ...sling, need: 10 },
    bigMagazine: { magazine: 2, reload: 2, need: 25 },
    closeSight: { zoom: 1.5, raise: 6, need: 50 },
  },
  selfLoader: {
    sling: { ...sling, need: 10 },
    bigMagazine: { magazine: 1.5, reload: 1.5, need: 25 },
    closeSight: { zoom: 1.5, raise: 6, need: 50 },
  },
  scopedRifle: {
    sling: { ...sling, need: 10 },
    bigMagazine: { magazine: 2, reload: 2, need: 25 },
  },
  lightGun: {
    sling: { ...sling, need: 10 },
    bigMagazine: { magazine: 1.5, reload: 1.5, need: 25 },
  },
};
export const gunTypes = Object.keys(fittingRules) as GunType[];
/** A type of gun's fittings, in the order they are earned. */
export const fittingsFor = (type: GunType) =>
  (Object.entries(fittingRules[type]) as [FittingId, FittingRules & { need: number }][]).map(([id, { need }]) => ({ id, need }));
export const pickOf = (type: GunType, id: FittingId): GunPick => `${type}:${id}`;

const known = new Set<unknown>(gunTypes.flatMap((type) => fittingsFor(type).map(({ id }) => pickOf(type, id))));
export const isGunPick = (pick: unknown): pick is GunPick => known.has(pick);
const split = (pick: GunPick) => pick.split(":") as [GunType, FittingId];
/** The known ones of what was sent or saved, one for each type of gun. */
export function readGunPicks(value: readonly unknown[]): GunPick[] {
  const picked = new Map<GunType, GunPick>();
  for (const pick of value) if (isGunPick(pick)) picked.set(split(pick)[0], pick);
  return [...picked.values()];
}
/** What he has picked for this gun. */
export function fittingFor(picked: readonly string[] | undefined, stats: Pick<WeaponStats, "role"> | undefined): FittingId | undefined {
  const type = gunTypeOf(stats),
    pick = picked?.find((p) => isGunPick(p) && split(p)[0] === type);
  return pick ? split(pick as GunPick)[1] : undefined;
}

/** A gun in somebody's hands. */
export interface FittedGun {
  fitting?: FittingId;
  equippedSlot?: "primary" | "sidearm";
  scavenged?: boolean;
}
/** What is fitted to the gun in his hands does: nothing to his pistol, or to a gun he took from the ground. */
export function fittingOn(p: FittedGun, stats: Pick<WeaponStats, "role"> | undefined): FittingRules | undefined {
  if (!p.fitting || p.scavenged || p.equippedSlot === "sidearm") return undefined;
  const type = gunTypeOf(stats);
  return type ? fittingRules[type][p.fitting] : undefined;
}
