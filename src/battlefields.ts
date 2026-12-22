import { sawmillMap } from "./sawmill-map";
import { flandersSkyMap } from "./flight-map";
import { fortVauxMap } from "./fort-vaux-map";
import { gallipoliMap } from "./gallipoli-map";
import type { MapDefinition } from "./map";
import { nightRaidMap } from "./night-map";
import { railheadMap } from "./railhead-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { trainingMap } from "./training-map";
import { ypresMap } from "./trench-map";
import { verdunOffensiveMap } from "./verdun-map";
import { villageOffensiveMap } from "./village-map";
import { zeppelinMap } from "./zeppelin-map";

// Maps offered in the briefing, in card order. A new map added here is picked up by the bot progress
// tests (src/bot-progress-suite.ts) on every mode battleModes (src/battle-modes.ts) lists for it.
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
