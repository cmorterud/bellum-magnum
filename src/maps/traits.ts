// Every battlefield's traits (src/map-traits.ts), by id. Apart from the cards,
// because the simulation's workers need these and none of the cards' words.
import type { MapTraits } from "../map-traits";
import type { MapId } from "./cards";
import { beershebaTraits } from "./beersheba/traits";
import { flandersSkyTraits } from "./flanders-sky/traits";
import { fortVauxTraits } from "./fort-vaux/traits";
import { gallipoliTraits } from "./gallipoli/traits";
import { lastTrenchTraits } from "./last-trench/traits";
import { nightRaidTraits } from "./night-raid/traits";
import { railheadTraits } from "./railhead/traits";
import { sawmillTraits } from "./sawmill/traits";
import { stEloiTraits } from "./st-eloi/traits";
import { souvilleTraits } from "./souville/traits";
import { springOffensiveTraits } from "./spring-offensive/traits";
import { testYardTraits } from "./test-yard/traits";
import { trainingTraits } from "./training/traits";
import { trenchesTraits } from "./trenches/traits";
import { verdunTraits } from "./verdun/traits";
import { villageTraits } from "./village/traits";
import { zeppelinTraits } from "./zeppelin/traits";

export const traitsById: Record<MapId, MapTraits> = {
  beersheba: beershebaTraits,
  "flanders-sky": flandersSkyTraits,
  "fort-vaux": fortVauxTraits,
  gallipoli: gallipoliTraits,
  "last-trench": lastTrenchTraits,
  "night-raid": nightRaidTraits,
  railhead: railheadTraits,
  sawmill: sawmillTraits,
  souville: souvilleTraits,
  "spring-offensive": springOffensiveTraits,
  "st-eloi": stEloiTraits,
  "test-yard": testYardTraits,
  training: trainingTraits,
  trenches: trenchesTraits,
  verdun: verdunTraits,
  village: villageTraits,
  zeppelin: zeppelinTraits,
};
