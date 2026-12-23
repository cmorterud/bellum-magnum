// The air over Flanders, April 1918: the field of the Dawn Patrol
// (src/missions/dawn-patrol.ts). Nobody sets foot on it, so to the rest of the
// game it is an empty sky; the country underneath is src/flight/land.ts.
import type { MapDefinition } from "./map";
import { lazyMap } from "./lazy-map";
import { aerodrome, airspace, landSize } from "./flight/land";

export const flandersSkyMap: MapDefinition = lazyMap({ id: "flanders-sky", name: "The air over Flanders" }, function* () {
  yield "sky";
  const area = { x0: aerodrome.x - 4, x1: aerodrome.x + 4, z0: aerodrome.z - 4, z1: aerodrome.z + 4 };
  return {
    id: "flanders-sky",
    name: "The air over Flanders",
    width: landSize.width,
    depth: landSize.depth,
    navSpacing: 250,
    defaultTeamSize: 2,
    maxTeamSize: 4,
    artillery: false,
    gas: false,
    flamethrower: false,
    scoring: "eliminations",
    sky: { floor: -400, fallLimit: -390, ceiling: airspace.ceiling + 150, spawnAreas: { blue: area, red: area } },
    spawn: { blue: { x: aerodrome.x, z: aerodrome.z }, red: { x: aerodrome.x, z: aerodrome.z } },
    sectors: [],
    boxes: [],
    vegetation: [],
  } as MapDefinition;
});
