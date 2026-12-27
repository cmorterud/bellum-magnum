import { clods, fragments, brass, tins, stakes, splinters } from "../../scatter-kinds";
import { nightRaidScene } from "../night-raid/scene";
import type { MapScene } from "../map-scene";

export const stEloiScene: MapScene = {
  // The same moon and broken cloud as over Ypres, with more mist on the ground.
  look: {
    ...nightRaidScene.look,
    sun: { ...nightRaidScene.look.sun, azimuth: 35 },
    atmosphere: { fieldMist: 0.1, trenchMist: 0.03 },
    flare: 0.5,
  },
  wind: { strength: 0.18, gust: 0.1, toward: 80 },
  // Clay thrown up by the mines: nothing grows here.
  scatter: [clods("#3b3228", "#463b2e"), fragments(), brass(0.03), tins(), stakes(0.022), splinters("#6d5a41", 0.05)],
  briefing: () => ({
    story:
      "April 1916. Mines have blown seven craters, and nobody knows who holds which. Your map can be wrong. Go and look. Shots and running give you away.",
  }),
};
