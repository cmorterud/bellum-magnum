// Which kits a side may take on a battlefield. The loadout screen lists these,
// and the simulation refuses anything else (a co-op page asking for a kit its
// army doesn't issue, or the anti-tank rifle with tanks switched off).
import { factions, lightMachineGuns, type FactionId, type Loadout } from "./loadouts";
import type { MapDefinition } from "./map";
import { masteryOffered } from "./class-mastery";
import { mortarMap } from "./mortar";
import { supportsTanks } from "./tanks";
import { mapTraits } from "./map-traits";

/** Maps whose only scoped rifles are the pickups at the perches. */
export const scopedAtPerches = (map: Pick<MapDefinition, "id">) => !!mapTraits(map).scopedPerches;

/** The kits a map's side issues, in the order the screen lists them. */
export function issuedKits(map: Pick<MapDefinition, "id" | "artillery" | "era">, faction: FactionId): Loadout[] {
  const f = factions[faction];
  // Sawmill Valley's scoped rifles lie at the ridge perches (src/map-armoury.ts).
  const marksman = !scopedAtPerches(map);
  return [
    "rifleman",
    // The self-loading rifle, on every front whatever its year, as the MP 18 is.
    ...(f.semiAuto ? ["assault" as const] : []),
    ...(marksman ? ["marksman" as const] : []),
    ...(f.periscope ? ["periscope" as const] : []),
    ...(lightMachineGuns(map, faction) ? ["support" as const] : []),
    "emplacement",
    ...(mortarMap(map) ? ["mortar" as const] : []),
    // Every army has its stretcher bearers (src/medic.ts).
    "medic",
    // And its sappers, with wire cutters and charges (src/sapper.ts).
    "sapper",
    // A spy in the enemy's coat (src/spy.ts), only in battles: not in missions or training.
    ...(masteryOffered(map as MapDefinition) ? ["spy" as const] : []),
    ...(supportsTanks(map) && f.antiTank ? ["antiTank" as const] : []),
  ];
}

/** Whether a soldier of this faction may take the kit here. */
export const kitIssued = (map: Pick<MapDefinition, "id" | "artillery" | "era">, faction: FactionId, loadout: Loadout, tanksOn: boolean) =>
  issuedKits(map, faction).includes(loadout) && (loadout !== "antiTank" || tanksOn);
