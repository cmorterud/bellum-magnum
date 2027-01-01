import { brass, rocks, splinters, stones, tuft } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

/** Sawmill Valley under snow, for the days round Christmas (src/season.ts). The ground and the rules are the same. */
export const sawmillChristmasScene: MapScene = {
  // The last light of a winter afternoon: a low gold sun, blue in the shade, and dark enough for candles.
  look: {
    sun: { color: "#ffc98c", intensity: 1.75, elevation: 18, azimuth: -60, shadowStrength: 0.66 },
    sky: { zenith: "#55789f", horizon: "#cfd0da", ground: "#8f9db4", clouds: 0.5, cloud: "#dfd6d8", glow: "#ffc890" },
    fog: { start: 60, end: 225 },
    grade: { brightness: 0, contrast: 1.02, saturation: 1.02, tint: "#f7f9fd" },
    vignette: 0.18,
    exposure: 0.84,
    ambient: 1.7,
    farClip: 240,
    atmosphere: { fieldMist: 0.16, trenchMist: 0, fieldWidth: 200 },
    // Snow lies where the meadow grew; the road, the lanes and fresh craters show through it.
    ground: { cover: 0.9, green: "#bcc6d4", straw: "#dadfe6" },
  },
  wind: { strength: 0.28, gust: 0.2, toward: 90 },
  scatter: [
    // Dead stalks standing out of the snow.
    tuft("#8d8466", "#c9c6b8", 0.7, [0.7, 1.3], 0.7),
    rocks("#c9ced4", "#8b8a86", 0.035),
    stones("#b9bdc2", "#85837e"),
    splinters("#a08155", 0.05),
    brass(0.03),
  ],
  snow: true,
  briefing: () => ({
    story:
      "Christmas in the mountains of France, 1915. Steal the enemy flag from their blockhouse and bring it to yours. The road is fast. The sunken lanes hide you. The timber slide is quickest.",
  }),
};
