import { tuft, flowers, bricks, stones, brass, fragments } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const villageScene: MapScene = {
  // Nimy, Sunday 23 August 1914: a misty morning, the sun low over the
  // German side of the canal. The mist off the water burns away and the day
  // turns hot: the sun climbs and whitens, and shadows harden (item 7).
  look: {
    sun: { color: "#ffd9ae", intensity: 1.3, elevation: 17, azimuth: 74, shadowStrength: 0.58 },
    sky: { zenith: "#7c93ad", horizon: "#d9d3c3", ground: "#6f6a5a", clouds: 0.3, cloud: "#efe7d8", glow: "#ffe0b3" },
    fog: { start: 60, end: 190 },
    // Mist close in at the whistle, gone after the first four minutes.
    fogLift: { start: 12, end: 105, seconds: 240 },
    grade: { brightness: 0.01, contrast: 1.02, saturation: 0.9, tint: "#fff6ea" },
    vignette: 0.24,
    exposure: 1.08,
    ambient: 1.8,
    // Fifteen minutes into the day: a high white sun, hard shadows, heat haze.
    sunPath: { seconds: 900, elevation: 46, azimuth: 40, intensity: 1.85, color: "#fff4e4", shadowStrength: 0.76 },
    // Mist lying along the canal and the water meadows.
    atmosphere: { fieldMist: 0.18, trenchMist: 0.12, fieldWidth: 190 },
    // High summer: thick meadow going to seed, granite setts in the streets.
    ground: { cover: 0.92, green: "#5f7a38", straw: "#a89d58", setts: "#8f8c86" },
  },
  wind: { strength: 0.4, gust: 0.3, toward: 58 },
  scatter: [
    tuft("#5c7637", "#a79f5c", 3.6, [0.85, 1.45], 0.35),
    flowers("#b3261c", "#46589f"),
    bricks(),
    stones("#8e8b82", "#6d6a63"),
    brass(0.05),
    fragments(0.03),
  ],
  briefing: (flags) => ({
    story:
      "Nimy, Mons, Sunday 23 August 1914. The British Expeditionary Force holds the loop of the Mons-Condé canal against the German First Army.",
    attacker: "Germany",
    attack:
      "Germany storms the canal crossings (the railway bridge, the swing bridge and the lock), then Nimy (the pottery works, the church and the town square), then the Mons rear (the station and the slag heap).",
    hold: `${flags} flags through the whole town, from the slag heap and Mons station in the British rear, through the brewery, the church and the pottery works, to the railway and swing bridges on the German bank.`,
  }),
};
