// Every soldier with the same fields from the start, set or not.
//
// A field added to an object later changes its shape, and code that meets
// many shapes looks each field up the slow way. Fifty seconds into a battle
// the soldiers had ten shapes between them, by who had been shaken, hit or
// had ridden a tank, and every one of the bots' loops over them paid for it.
import { shaped } from "../net/delta";
import type { Soldier } from "../sim-types";

type Optional = { [K in keyof Soldier]-?: undefined extends Soldier[K] ? K : never }[keyof Soldier];
const unset: Record<Exclude<Optional, SetAtOnce>, undefined> = {
  faction: undefined,
  loadout: undefined,
  pendingLoadout: undefined,
  unarmed: undefined,
  strawDummy: undefined,
  figureTarget: undefined,
  deployAt: undefined,
  groundUntil: undefined,
  nextGround: undefined,
  dash: undefined,
  nextDash: undefined,
  weaponId: undefined,
  weaponChange: undefined,
  equippedSlot: undefined,
  inventory: undefined,
  weaponDropped: undefined,
  scavenged: undefined,
  club: undefined,
  slung: undefined,
  valour: undefined,
  kick: undefined,
  shove: undefined,
  name: undefined,
  away: undefined,
  chute: undefined,
  aloft: undefined,
  horse: undefined,
  thrown: undefined,
  behind: undefined,
  burdened: undefined,
  upAt: undefined,
  plate: undefined,
  commandInteractHeld: undefined,
  aimMotion: undefined,
  aimSince: undefined,
  rifleGrenades: undefined,
  grenadeResupplyAt: undefined,
  plateLaid: undefined,
  wireCut: undefined,
  bagging: undefined,
  shock: undefined,
  concussedAt: undefined,
  concussion: undefined,
  buriedUntil: undefined,
  buriedAt: undefined,
  periscope: undefined,
  mountedGun: undefined,
  tank: undefined,
  sidecar: undefined,
  slide: undefined,
  emplacementLost: undefined,
  packedEmplacement: undefined,
  flameKit: undefined,
  flamePrimary: undefined,
  burnUntil: undefined,
  burnSource: undefined,
  burnTeam: undefined,
  burnFrom: undefined,
  lastFlameHitAt: undefined,
  flameThreatUntil: undefined,
  flameThreatFrom: undefined,
  lastHit: undefined,
  woundMarks: undefined,
  marked: undefined,
  boundaryWarning: undefined,
  recentDamage: undefined,
  lastDeath: undefined,
  downed: undefined,
  downedThisLife: undefined,
  tending: undefined,
  dressing: undefined,
  dressed: undefined,
  dressingOf: undefined,
  rescueOf: undefined,
  rescueDrag: undefined,
  carrying: undefined,
  gasMask: undefined,
  gasEscape: undefined,
  gasClearSince: undefined,
  gasNoticed: undefined,
  villagePlan: undefined,
  charge: undefined,
  shaken: undefined,
  nextLoneCharge: undefined,
};
// Optional, but every new soldier sets them (src/simulation.ts).
type SetAtOnce = "combatReaction" | "combatCover" | "nextCombatReaction" | "nextCombatCover";

let blank: Record<string, unknown> | undefined;
export function shapedSoldier(soldier: Soldier): Soldier {
  blank ??= shaped([...Object.keys(soldier), ...Object.keys(unset)]);
  return Object.assign({ ...blank }, soldier) as unknown as Soldier;
}
