import { ctfMap, ctfOnly, supportsCtf } from "./ctf";
import { dominationMap } from "./offensive";
import { ordersMap, supportsOrders } from "./orders";
import { holdMap, supportsHold } from "./hold-line";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import "./missions/all";
import { missionMap, supportsMission } from "./missions/scripts";
import { layoutPatches, withLayoutPatch } from "./map-layout-patch";

export interface BattleMode {
  // The ?mode= value, or "default" for the map's own scoring.
  id: string;
  map: MapDefinition;
}
// Every mode a battlefield can be played in. A new mode belongs here as well
// as in the briefing, so the bot progress tests play it.
// Each is laid out with its committed layout patch (src/map-layout-patch.ts);
// the map editor passes no patches to get the code's own layout.
export function battleModes(map: MapDefinition, patches = layoutPatches): BattleMode[] {
  if (mapTraits(map).missionOnly) return [{ id: "mission", map: missionMap(map) }];
  return [
    { id: "default", map: withLayoutPatch(map, patches) },
    // A map that plans an attack (src/offensive.ts) is also held against waves of it
    // (src/hold-line.ts), and played as domination.
    ...(supportsHold(map) ? [{ id: "hold", map: holdMap(withLayoutPatch(map, patches)) }] : []),
    ...(map.offensive ? [{ id: "domination", map: withLayoutPatch(dominationMap(map), patches) }] : []),
    ...(supportsOrders(map) ? [{ id: "orders", map: withLayoutPatch(ordersMap(dominationMap(map)), patches) }] : []),
    ...(supportsCtf(map) && !ctfOnly(map) ? [{ id: "ctf", map: withLayoutPatch(ctfMap(map), patches) }] : []),
    ...(supportsMission(map) ? [{ id: "mission", map: missionMap(map) }] : []),
  ];
}
