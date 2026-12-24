// What a battlefield lays out for whoever gets there first (Sawmill Valley):
// weapons waiting at fixed spots, back a while after someone takes them, and
// machine guns standing in fixed nests that either side can man.
//
// Pickups are dropped weapons (src/weapon-drops.ts) tagged with their spot,
// so taking one is the usual Interact. Nests are emplacements
// (src/emplacements.ts) owned by no soldier: their owner key is negative
// (nestOwner), they turn all the way round, and the team is whoever sits at
// them. A wrecked nest is set up again after its delay.
import { emplacementRules, type Emplacement } from "./emplacements";
import { emplacedGunName, factionFor, factions } from "./loadouts";
import { groundHeight, topSurface, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import { roofClimb, type RoofClimb } from "./roof-climb";
import { closeQuartersRules, foundSpots, foundWeapon, type FoundSpot } from "./close-quarters";
import { layWeapon } from "./weapon-drops";
import { weaponProfile } from "./weapons";

export interface MapPickup extends Vec {
  id: string;
  // The side whose army's weapon lies here: a ridge's hide holds its own side's scoped rifle.
  team: Team;
  // Muzzle direction (0 = toward -z).
  yaw: number;
  kind: "scoped";
  // Stands on the highest surface at its spot (a roof) instead of the ground.
  onTop?: boolean;
}
export interface MapNest extends Vec {
  id: string;
  yaw: number;
  // Stands on the highest surface at its spot (a roof) instead of the ground.
  onTop?: boolean;
  // Behind an embrasure (src/pillbox.ts): it bears only to the front, and this side's bots keep
  // a gunner at it while the flag beside it is theirs (src/bot-garrison.ts).
  garrison?: Team;
}
/** Where a nest or waiting weapon stands: the ground, or the roof over it when placed on top. */
export const armouryHeight = (spot: Vec & { onTop?: boolean }, map: MapDefinition) =>
  spot.onTop ? topSurface(spot.x, spot.z, map) : groundHeight(spot.x, spot.z, map);
/** The way up to a point on a roof (src/roof-climb.ts): undefined on the ground, null where there are no steps up. */
export function climbFor(map: MapDefinition, at: V3): RoofClimb | null | undefined {
  return at.y - groundHeight(at.x, at.z, map) > 1.5 ? roofClimb(map, at) : undefined;
}
// A spot up on a roof with no steps a soldier can walk up: bots leave it to players.
export const outOfReach = (spot: Vec & { onTop?: boolean }, map: MapDefinition) =>
  !!spot.onTop && climbFor(map, { x: spot.x, y: armouryHeight(spot, map), z: spot.z }) === null;
export const armouryRules = {
  // A taken weapon is back on its spot this long after.
  pickupSeconds: 30,
  // A wrecked nest is set up again this long after.
  nestSeconds: 45,
};
// Owner keys of the map's nests in Game.emplacements: below every soldier id
// (and clear of the crewed field guns' -1, -2, ...).
export const nestOwner = (index: number) => -100 - index;
export const isNest = (gun: Pick<Emplacement, "owner">) => gun.owner <= -100;

export interface ArmouryState {
  pickups: Record<string, { drop?: number; takenAt?: number }>;
  nests: Record<string, { destroyedAt?: number }>;
}
export const createArmoury = (): ArmouryState => ({ pickups: {}, nests: {} });

// Every waiting weapon of a match: those the map places, and the
// close-quarters weapons by its flags (src/close-quarters.ts).
type Waiting = MapPickup | FoundSpot;
const waiting = (map: MapDefinition): Waiting[] => [...(map.weaponPickups ?? []), ...foundSpots(map)];
const returnSeconds = (spot: Waiting) => (spot.kind === "scoped" ? armouryRules.pickupSeconds : closeQuartersRules.returnSeconds);

function layPickup(g: Game, spot: Waiting) {
  if (spot.kind !== "scoped") {
    const at: V3 = { x: spot.x, y: spot.y, z: spot.z };
    const found = layWeapon(g, foundWeapon(spot.kind), at, spot.yaw, { team: "blue" });
    found.pickup = spot.id;
    g.armoury.pickups[spot.id] = { drop: found.id };
    return;
  }
  const f = factions[factionFor(g.map, spot.team)];
  const id = f.scoped,
    profile = weaponProfile({ weapon: "serviceRifle", weaponId: id });
  const at: V3 = { x: spot.x, y: armouryHeight(spot, g.map), z: spot.z };
  const drop = layWeapon(
    g,
    { kind: "serviceRifle", id, ammo: profile.magazine, reserve: profile.reserve, nextShot: 0, lastShotAt: -1000 },
    at,
    spot.yaw,
    { team: spot.team, faction: factionFor(g.map, spot.team) },
  );
  drop.pickup = spot.id;
  g.armoury.pickups[spot.id] = { drop: drop.id };
}

function setNest(g: Game, nest: MapNest, index: number) {
  const y = armouryHeight(nest, g.map);
  const at: V3 = { x: nest.x, y, z: nest.z };
  const back = emplacementRules.operatorOffset;
  const seat: V3 = { x: nest.x - Math.sin(nest.yaw) * back, y, z: nest.z + Math.cos(nest.yaw) * back };
  const weaponId = emplacedGunName("german", g.map.era);
  const { magazine, reserve } = weaponProfile({ weapon: "machineGun", weaponId });
  g.emplacements.set(nestOwner(index), {
    at,
    seat,
    baseYaw: nest.yaw,
    yaw: nest.yaw,
    pitch: 0,
    owner: nestOwner(index),
    team: nest.garrison ?? "blue",
    neutral: true,
    turns: !nest.garrison,
    weaponId,
    hp: emplacementRules.durability,
    readyAt: g.tick,
    ammo: magazine,
    reserve: reserve * 2,
    reloadAt: 0,
    nextShot: g.tick,
    lastShotAt: -1000,
    barrel: { heat: 0, overheated: false },
  });
  g.armoury.nests[nest.id] = {};
}

/** Lays out every pickup and nest the map has, at the start of a match. */
export function layOutArmoury(g: Game) {
  for (const spot of waiting(g.map)) layPickup(g, spot);
  (g.map.nests ?? []).forEach((nest, i) => setNest(g, nest, i));
}

export function advanceArmoury(g: Game) {
  const map = g.map;
  for (const spot of waiting(map)) {
    const state = (g.armoury.pickups[spot.id] ??= {});
    if (state.drop !== undefined && !g.weaponDrops.list.some((d) => d.id === state.drop)) {
      state.drop = undefined;
      state.takenAt = g.tick;
    }
    if (state.drop === undefined && g.tick - (state.takenAt ?? -Infinity) >= returnSeconds(spot) * 30) layPickup(g, spot);
  }
  (map.nests ?? []).forEach((nest, i) => {
    const state = (g.armoury.nests[nest.id] ??= {});
    if (g.emplacements.has(nestOwner(i))) return;
    state.destroyedAt ??= g.tick;
    if (g.tick - state.destroyedAt >= armouryRules.nestSeconds * 30) setNest(g, nest, i);
  });
}

/** Whether a spot's weapon is lying there now. */
export function pickupWaiting(g: Game, spot: MapPickup) {
  return g.armoury.pickups[spot.id]?.drop !== undefined;
}
/** Where a bot sent for a spot's weapon goes: the spot itself, to take the weapon up and then hold there. */
export function perchGoal(g: Game, id: string): V3 | undefined {
  const spot = g.map.weaponPickups?.find((s) => s.id === id);
  return spot && { x: spot.x, z: spot.z, y: armouryHeight(spot, g.map) };
}
/** The nest a soldier is closest to and could take, within `range`. */
export function freeNestNear(g: Game, p: Pick<Soldier, "x" | "z">, range: number) {
  let best: Emplacement | undefined,
    distance = range;
  for (const gun of g.emplacements.values()) {
    if (!isNest(gun) || gun.operator !== undefined) continue;
    const d = Math.hypot(gun.seat.x - p.x, gun.seat.z - p.z);
    if (d < distance) {
      best = gun;
      distance = d;
    }
  }
  return best;
}
/** Map fields this module reads, for the lazy map's field list. */
export type ArmouryFields = Pick<MapDefinition, "weaponPickups" | "nests">;
