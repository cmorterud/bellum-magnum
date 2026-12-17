import { ctfMap, ctfOnly, supportsCtf } from "./ctf";
import { sawmillMap } from "./sawmill-map";
import { dominationMap } from "./offensive";
import { fortVauxMap } from "./fort-vaux-map";
import { gallipoliMap } from "./gallipoli-map";
import { headlandMap } from "./headland-map";
import type { MapDefinition } from "./map";
import { layoutPatches, withLayoutPatch } from "./map-layout-patch";
import { nightRaidMap } from "./night-map";
import { railheadMap } from "./railhead-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { trainingMap } from "./training-map";
import { ypresMap } from "./trench-map";
import { verdunOffensiveMap } from "./verdun-map";
import { villageOffensiveMap } from "./village-map";
import { zeppelinMap } from "./zeppelin-map";

// Maps offered in the briefing, in card order. Industrial is no longer
// offered, but ?map=industrial still opens it for the CI combat and Armory
// browser checks. A new map added here is picked up by the bot progress
// tests (src/bot-progress-suite.ts) on every mode battleModes lists for it.
export const battlefields: readonly MapDefinition[] = [
  fortVauxMap,
  zeppelinMap,
  trainingMap,
  ypresMap,
  nightRaidMap,
  villageOffensiveMap,
  verdunOffensiveMap,
  springOffensiveMap,
  gallipoliMap,
  headlandMap,
  sawmillMap,
  railheadMap,
];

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
  return [
    { id: "default", map: withLayoutPatch(map, patches) },
    // A map that plans an attack (src/offensive.ts) is also played as domination.
    ...(map.offensive ? [{ id: "domination", map: withLayoutPatch(dominationMap(map), patches) }] : []),
    ...(supportsCtf(map) && !ctfOnly(map) ? [{ id: "ctf", map: withLayoutPatch(ctfMap(map), patches) }] : []),
  ];
}
