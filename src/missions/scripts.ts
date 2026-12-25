import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import type { MissionId, MissionScript } from "./types";

// Each mission's script is fetched when someone plays it: the page, the solo
// battle's worker and the co-op Worker await loadMission before they lay out
// the map. Tests and tools that go through every mode import ./all instead.
const loaders: Record<MissionId, () => Promise<MissionScript>> = {
  airship: async () => (await import("./airship")).airship,
  "lights-out": async () => (await import("./lights-out")).lightsOut,
  "eye-in-the-sky": async () => (await import("./eye-in-the-sky")).eyeInTheSky,
  "dawn-patrol": async () => (await import("./dawn-patrol")).dawnPatrol,
  charge: async () => (await import("./charge")).charge,
};
const loaded = new Map<MissionId, MissionScript>();
export const addMission = (id: MissionId, script: MissionScript) => void loaded.set(id, script);
export async function loadMission(id: MissionId) {
  if (!loaded.has(id)) addMission(id, await loaders[id]());
}
export function missionScript(id: MissionId): MissionScript {
  const script = loaded.get(id);
  if (!script) throw Error(`Mission ${id} has not been loaded (loadMission)`);
  return script;
}

export const missionOf = (map: Pick<MapDefinition, "id">): MissionId | undefined => mapTraits(map).mission;
export const supportsMission = (map: Pick<MapDefinition, "id">) => !!missionOf(map);
/** The battlefield laid out for its mission: no flags to fight for, no guns behind either side. */
export function missionMap(map: MapDefinition): MapDefinition {
  const id = missionOf(map);
  if (!id) return map;
  const { plan, field } = missionScript(id);
  const { offensive: _offensive, ...rest } = field ? field(map) : map;
  return { ...rest, scoring: "eliminations", artillery: false, mission: plan };
}
