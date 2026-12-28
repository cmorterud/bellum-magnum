import { tuft, stones, brass, tins, stakes, fragments, weeds, wisps, lips } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const springOffensiveScene: MapScene = {
  // 21 March 1918: thick white fog over the chalk at dawn, burning off as
  // the sun climbs behind the German lines.
  look: {
    sun: { color: "#f4dcb8", intensity: 1.05, elevation: 18, azimuth: 80, shadowStrength: 0.5 },
    sky: { zenith: "#7d8a98", horizon: "#c3c6c2", ground: "#55564b", clouds: 0.7, cloud: "#b9bcba", glow: "#f1d6ae" },
    fog: { start: 40, end: 300 },
    fogLift: { start: 4, end: 55, seconds: 180 },
    // Ten minutes of the morning: the low sun climbs out of the fog and whitens.
    sunPath: { seconds: 600, elevation: 33, azimuth: 64, intensity: 1.32, color: "#f7ead8", shadowStrength: 0.68 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.8, tint: "#eef0ee" },
    vignette: 0.34,
    exposure: 1.1,
    ambient: 1.8,
    farClip: 440,
    atmosphere: { fieldMist: 0.26, trenchMist: 0.2, fieldWidth: 140 },
    // Downland turf at the end of winter: bleached straw with the first green.
    ground: { cover: 0.72, green: "#6b7444", straw: "#a69a68", setts: "#8b8880" },
  },
  // 21 March 1918: dense still fog at dawn, so barely a breath of wind.
  wind: { strength: 0.2, gust: 0.18, toward: 75 },
  // St Quentin, March 1918: a year-old British zone on chalk downland.
  scatter: [
    tuft("#6d7345", "#b0a46f", 3.4, [0.7, 1.15], 0.45),
    stones("#cdc8b8", "#3f4248", "chalkFlint", 0.32),
    brass(),
    tins(),
    stakes(),
    fragments(0.04),
    weeds("#7d8248", "#c4b8a6", 2.2),
    wisps("#a89a68", "#6b5236", 0.4),
    lips("#8a8a52", "#6a5a44"),
  ],
  skyline: "basilica",
  briefing: () => ({
    story: "France, 21 March 1918. German soldiers come out of the fog. The British hold the trenches.",
    attacker: "Germany",
  }),
};
