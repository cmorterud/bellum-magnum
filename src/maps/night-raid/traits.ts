import type { MapTraits } from "../../map-traits";

export const nightRaidTraits: MapTraits = {
  armies: { blue: "british", red: "german" },
  ground: "mud",
  brick: true,
  front: true,
  trenchSpawns: true,
  dressing: ["ypres-ground"],
  mission: "lights-out",
  missionOnly: true,
  quietStart: true,
};
