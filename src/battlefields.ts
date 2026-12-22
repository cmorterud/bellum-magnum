import { ctfMap, ctfOnly, supportsCtf } from "./ctf";
import { sawmillMap } from "./sawmill-map";
import { dominationMap } from "./offensive";
import { flandersSkyMap } from "./flight-map";
import { fortVauxMap } from "./fort-vaux-map";
import { gallipoliMap } from "./gallipoli-map";
import { holdMap, supportsHold } from "./hold-line";
import type { MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import { missionMap, supportsMission } from "./missions/scripts";
import { layoutPatches, withLayoutPatch } from "./map-layout-patch";
import { nightRaidMap } from "./night-map";
import { railheadMap } from "./railhead-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { trainingMap } from "./training-map";
import { ypresMap } from "./trench-map";
import { verdunOffensiveMap } from "./verdun-map";
import { villageOffensiveMap } from "./village-map";
import { zeppelinMap } from "./zeppelin-map";

// Maps offered in the briefing, in card order. A new map added here is picked up by the bot progress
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
  sawmillMap,
  railheadMap,
];

// Fields with nothing but a mission on them: offered like the others, but no battle is fought there.
export const missionFields: readonly MapDefinition[] = [flandersSkyMap];
/** Everything a player can pick. */
export const everyField: readonly MapDefinition[] = [...battlefields, ...missionFields];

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
    ...(supportsCtf(map) && !ctfOnly(map) ? [{ id: "ctf", map: withLayoutPatch(ctfMap(map), patches) }] : []),
    ...(supportsMission(map) ? [{ id: "mission", map: missionMap(map) }] : []),
  ];
}
