import { withFlagJobs } from "../flag-jobs";
import { withGunCars } from "../gun-cars";
import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import { forgetRoutes } from "../navigation";
import type { CoopMapId, CoopMode } from "./protocol";

// The co-op Worker loads a battlefield when a room first fights on it: built
// all at once, the maps took seconds of start-up, past what a Worker allows.
// The camp is src/coop/room-battle.ts.
const loaders: Partial<Record<CoopMapId, () => Promise<MapDefinition>>> = {
  "fort-vaux": async () => (await import("../fort-vaux-map")).fortVauxMap,
  zeppelin: async () => (await import("../zeppelin-map")).zeppelinMap,
  trenches: async () => (await import("../ypres-map")).ypresMap,
  "night-raid": async () => (await import("../night-map")).nightRaidMap,
  village: async () => (await import("../village-map")).villageOffensiveMap,
  verdun: async () => (await import("../verdun-map")).verdunOffensiveMap,
  "spring-offensive": async () => (await import("../spring-offensive-map")).springOffensiveMap,
  gallipoli: async () => (await import("../gallipoli-map")).gallipoliMap,
  railhead: async () => (await import("../railhead-map")).railheadMap,
  "st-eloi": async () => (await import("../st-eloi-map")).stEloiMap,
  "flanders-sky": async () => (await import("../flight-map")).flandersSkyMap,
  beersheba: async () => (await import("../beersheba-map")).beershebaMap,
  sawmill: async () => (await import("../sawmill-map")).sawmillMap,
};
export const loadCoopMap = (id: CoopMapId) => {
  // Ids arrive from pages and workers: only the battlefields above load.
  const load = Object.hasOwn(loaders, id) && loaders[id];
  if (!load) throw Error(`No co-op battlefield ${String(id)}`);
  return load();
};

/**
 * The battlefield laid out for a co-op mode, and the mode it really plays:
 * capture the flag only where the map lays it out, domination only where it
 * differs from the map's own mode (src/ctf-hud.ts modeChoice offers the same).
 * `trial` may put another layout of it in its place (src/wide-flags.ts), and `allJobs`
 * gives every flag a job (src/flag-jobs.ts); no room has either.
 */
type Trial = (map: MapDefinition) => MapDefinition | undefined;
export async function loadCoopBattle(
  id: CoopMapId,
  mode: CoopMode,
  trial?: Trial,
  allJobs = false,
): Promise<{ map: MapDefinition; mode: CoopMode }> {
  const { withLayoutPatch } = await import("../map-layout-patch");
  const battle = await laidOut(id, mode, trial, allJobs);
  return { ...battle, map: withLayoutPatch(battle.map) };
}
async function laidOut(
  id: CoopMapId,
  mode: CoopMode,
  trial: Trial | undefined,
  allJobs: boolean,
): Promise<{ map: MapDefinition; mode: CoopMode }> {
  const usual = await loadCoopMap(id),
    base = trial?.(usual) ?? usual;
  // Built before a mode is laid out on it. A copy of an unbuilt map keeps its fields in another
  // order, and the room then refused every page as a different version (coopMapRevision).
  void base.width;
  // A field with nothing but a mission on it plays that, whatever was asked for.
  if (mapTraits(base).missionOnly) mode = "mission";
  if (mapTraits(base).ctfOnly) mode = "ctf";
  if (mode === "ctf") {
    const { ctfMap, supportsCtf } = await import("../ctf");
    if (supportsCtf(base)) return { map: ctfMap(base), mode };
  }
  if (mode === "hold" && base.offensive) {
    const { holdMap } = await import("../hold-line"),
      { withLayoutPatch } = await import("../map-layout-patch");
    return { map: holdMap(withLayoutPatch(base)), mode };
  }
  if (mode === "mission") {
    const { loadMission, missionMap, missionOf } = await import("../missions/scripts"),
      mission = missionOf(base);
    if (mission) {
      await loadMission(mission);
      return { map: missionMap(base), mode };
    }
  }
  if (mode === "orders" && base.ordersLayout) {
    const { dominationMap } = await import("../offensive"),
      { ordersMap } = await import("../orders");
    return { map: ordersMap(dominationMap(base)), mode };
  }
  if (mode === "domination" && base.offensive) {
    const { dominationMap } = await import("../offensive");
    return { map: dominationMap(base), mode };
  }
  // An attack has its gun cars, and the jobs that take its flags.
  return { map: withFlagJobs(withGunCars(base), allJobs), mode: "map" };
}

/** The battlefields fought on since this server started: what each was built from stays in memory for good. */
export const foughtOn = new Set<string>();
/**
 * Keeps only the battlefield being fought on. A public battle votes itself from
 * map to map for hours, and all eight of them prepared came to 141 MB, more
 * than the 128 a Worker may use (2026-12-28).
 */
export function dropOtherMaps(maps: Record<string, { map: MapDefinition }>, playing: MapDefinition) {
  foughtOn.add(playing.id);
  for (const key of Object.keys(maps)) {
    const { map } = maps[key];
    if (map === playing) continue;
    forgetRoutes(map);
    delete maps[key];
  }
}
