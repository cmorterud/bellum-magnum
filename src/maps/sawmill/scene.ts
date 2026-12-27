import { tuft, flowers, stones, splinters, brass, fragments, ferns, cushions, rocks } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const sawmillScene: MapScene = {
  // A clear Vosges morning: low sun over the eastern ridge, cool shade in the
  // pines, haze filling the far end of the valley.
  look: {
    sun: { color: "#fff0d8", intensity: 1.75, elevation: 34, azimuth: -60, shadowStrength: 0.7 },
    sky: { zenith: "#5d8fc4", horizon: "#cdd9dc", ground: "#6f7a5e", clouds: 0.3, cloud: "#f5f6f2", glow: "#fff1d6" },
    fog: { start: 80, end: 230 },
    grade: { brightness: 0, contrast: 1.02, saturation: 1.05, tint: "#f8fbf4" },
    vignette: 0.18,
    exposure: 1.03,
    ambient: 2,
    farClip: 240,
    atmosphere: { fieldMist: 0.14, trenchMist: 0, fieldWidth: 200 },
    // A mountain hay meadow in June, uncut because of the war.
    ground: { cover: 0.9, green: "#5b6839", straw: "#9d955f" },
  },
  // A mountain valley: the breeze runs along it, gusting through the pines.
  wind: { strength: 0.45, gust: 0.38, toward: 90 },
  // The Vosges valley: thick summer turf, granite stones, sawdust and chips by the mill.
  scatter: [
    tuft("#5d7a3a", "#9f9c58", 4.4, [0.85, 1.6], 0.35),
    flowers("#e6dfca", "#8a62a8", 1.1),
    // Bilberry on the slopes, bracken under the pines, and granite working up through both.
    { ...cushions("#7f9450", "#a39a58", 0.22), size: [0.4, 0.95] },
    ferns("#5c7a3a", "#94874a", 0.6),
    rocks("#a29d92", "#7b776d", 0.035),
    stones("#a29d92", "#7b776d"),
    splinters("#a08155", 0.05),
    brass(0.03),
    fragments(0.01),
  ],
  briefing: () => ({
    story:
      "The mountains of France, 1915. Steal the enemy flag from their blockhouse and bring it to yours. The road is fast. The sunken lanes hide you. The timber slide is quickest.",
  }),
};
