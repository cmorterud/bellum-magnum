// What a room's Worker loads for its squad: a battlefield (src/coop/maps.ts),
// or the camp with the sergeant's course. Apart from maps.ts, because a page's
// own battle worker loads battlefields too and never needs the camp.
import type { MapDefinition } from "../map";
import { prepareNavigation } from "../navigation";
import { terrainCeilings } from "../terrain-ray-bounds";
import { loadCoopBattle } from "./maps";
import { coopCampIds, type CoopMapId, type CoopMode } from "./protocol";

export async function loadRoomBattle(id: CoopMapId, mode: CoopMode): Promise<{ map: MapDefinition; mode: CoopMode }> {
  if (!coopCampIds.includes(id)) return loadCoopBattle(id, mode);
  const { loadDrill } = await import("./drill"),
    { withLayoutPatch } = await import("../map-layout-patch"),
    { trainingMap } = await import("../training-map");
  await loadDrill();
  return { map: withLayoutPatch(trainingMap), mode: "map" };
}

/**
 * Everything the first men to move would otherwise work out in the middle of the
 * battle: the routes over the whole field, and how high its ground stands. On Fort
 * Vaux the first bot to ask for a path stopped the live room for half a second
 * (2026-12-28). A page does the same on its loading screen.
 *
 * In one go, while nobody plays yet: a pause here would let players come and go
 * in the middle of a start. And only for the battle about to start: a leader
 * trying one battlefield after another would otherwise fill the Worker's memory
 * with their routes.
 */
export function prepareRoomBattle(map: MapDefinition) {
  prepareNavigation(map);
  terrainCeilings(map);
}
