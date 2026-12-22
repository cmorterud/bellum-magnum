import type { MapTraits } from "../../map-traits";

export const trenchesTraits: MapTraits = {
  armies: { blue: "british", red: "german" },
  ground: "mud",
  brick: true,
  tanks: true,
  rain: true,
  front: true,
  trenchSpawns: true,
  dressing: ["ypres-ground", "ypres-field"],
};
