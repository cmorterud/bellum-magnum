// What a room's Worker loads for its squad: a battlefield (src/coop/maps.ts),
// or the camp with the sergeant's course. Apart from maps.ts, because a page's
// own battle worker loads battlefields too and never needs the camp.
import type { MapDefinition } from "../map";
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
