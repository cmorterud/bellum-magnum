import { tuft, flowers, stones, splinters, brass, fragments } from "../../scatter-kinds";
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
    tuft("#5d7a3a", "#9f9c58", 3.4, [0.85, 1.5], 0.35),
    flowers("#d9d3c0", "#8a62a8", 0.6),
    stones("#a29d92", "#7b776d"),
    splinters("#a08155", 0.05),
    brass(0.03),
    fragments(0.01),
  ],
  briefing: () => ({
    story:
      "The Vosges, 1915. French chasseurs and German mountain troops hold a blockhouse at each end of a narrow valley. Take the enemy's flag from their blockhouse and bring it home to your own. The road over the bridge is the quick way across and the sunken lane under each ridge the hidden one. Behind the blockhouse a covered trench climbs to the timber slide, and a sledge down it is the fast way back.",
  }),
};
