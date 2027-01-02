// Every battlefield's scene (map-scene.ts), by id. The compiler asks for a new one here.
import type { MapId } from "./cards";
import { beershebaScene } from "./beersheba/scene";
import { flandersSkyScene } from "./flanders-sky/scene";
import { fortVauxScene } from "./fort-vaux/scene";
import { gallipoliScene } from "./gallipoli/scene";
import { lastTrenchScene } from "./last-trench/scene";
import { nightRaidScene } from "./night-raid/scene";
import { railheadScene } from "./railhead/scene";
import { season } from "../season";
import { sawmillChristmasScene } from "./sawmill/christmas";
import { sawmillScene } from "./sawmill/scene";
import { stEloiScene } from "./st-eloi/scene";
import { souvilleScene } from "./souville/scene";
import { springOffensiveScene } from "./spring-offensive/scene";
import { testYardScene } from "./test-yard/scene";
import { trainingScene } from "./training/scene";
import { trenchesScene } from "./trenches/scene";
import { verdunScene } from "./verdun/scene";
import { villageScene } from "./village/scene";
import { zeppelinScene } from "./zeppelin/scene";
import type { MapScene } from "./map-scene";

export const mapScenes: Record<MapId, MapScene> = {
  "fort-vaux": fortVauxScene,
  zeppelin: zeppelinScene,
  training: trainingScene,
  trenches: trenchesScene,
  "night-raid": nightRaidScene,
  "last-trench": lastTrenchScene,
  village: villageScene,
  verdun: verdunScene,
  "spring-offensive": springOffensiveScene,
  gallipoli: gallipoliScene,
  sawmill: season === "christmas" ? sawmillChristmasScene : sawmillScene,
  railhead: railheadScene,
  beersheba: beershebaScene,
  "flanders-sky": flandersSkyScene,
  "st-eloi": stEloiScene,
  souville: souvilleScene,
  "test-yard": testYardScene,
};
