import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import { airship } from "./airship";
import { dawnPatrol } from "./dawn-patrol";
import { eyeInTheSky } from "./eye-in-the-sky";
import { lightsOut } from "./lights-out";
import type { MissionId, MissionScript } from "./types";

export const scripts: Record<MissionId, MissionScript> = {
  airship,
  "lights-out": lightsOut,
  "eye-in-the-sky": eyeInTheSky,
  "dawn-patrol": dawnPatrol,
};

export const missionOf = (map: Pick<MapDefinition, "id">): MissionId | undefined => mapTraits(map).mission;
export const supportsMission = (map: Pick<MapDefinition, "id">) => !!missionOf(map);
/** The battlefield laid out for its mission: no flags to fight for, no guns behind either side. */
export function missionMap(map: MapDefinition): MapDefinition {
  const id = missionOf(map);
  if (!id) return map;
  const { offensive: _offensive, ...rest } = map;
  return { ...rest, scoring: "eliminations", artillery: false, mission: scripts[id].plan };
}
