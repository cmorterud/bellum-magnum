import { beershebaMap } from "./beersheba-map";
import { sawmillMap } from "./sawmill-map";
import { flandersSkyMap } from "./flight-map";
import { fortVauxMap } from "./fort-vaux-map";
import { gallipoliMap } from "./gallipoli-map";
import type { MapDefinition } from "./map";
import { mapCards, type OfferedMapId } from "./maps/cards";
import { lastTrenchMap } from "./last-trench-map";
import { nightRaidMap } from "./night-map";
import { railheadMap } from "./railhead-map";
import { stEloiMap } from "./st-eloi-map";
import { souvilleOffensiveMap } from "./souville-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { trainingMap } from "./training-map";
import { ypresMap } from "./ypres-map";
import { verdunOffensiveMap } from "./verdun-map";
import { villageOffensiveMap } from "./village-map";
import { zeppelinMap } from "./zeppelin-map";

const byId: Record<OfferedMapId, MapDefinition> = {
  "fort-vaux": fortVauxMap,
  zeppelin: zeppelinMap,
  training: trainingMap,
  trenches: ypresMap,
  "night-raid": nightRaidMap,
  "last-trench": lastTrenchMap,
  village: villageOffensiveMap,
  verdun: verdunOffensiveMap,
  "spring-offensive": springOffensiveMap,
  gallipoli: gallipoliMap,
  sawmill: sawmillMap,
  railhead: railheadMap,
  "st-eloi": stEloiMap,
  "flanders-sky": flandersSkyMap,
  beersheba: beershebaMap,
  souville: souvilleOffensiveMap,
};
// Maps offered in the briefing, in card order. A new map added here is picked up by the bot progress
// tests (src/bot-progress-suite.ts) on every mode battleModes (src/battle-modes.ts) lists for it.
export const battlefields: readonly MapDefinition[] = mapCards
  .filter((card) => !card.traits.missionOnly && !card.traits.horde)
  .map((card) => byId[card.id]);

// Fields with nothing but a mission on them: offered like the others, but no battle is fought there.
export const missionFields: readonly MapDefinition[] = mapCards.filter((card) => card.traits.missionOnly).map((card) => byId[card.id]);
/** Everything a player can pick, in the briefing's order. */
export const everyField: readonly MapDefinition[] = mapCards.map((card) => byId[card.id]);
