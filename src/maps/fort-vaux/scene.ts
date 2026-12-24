import { stones, brass, tins, fragments } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const fortVauxScene: MapScene = {
  look: {
    sun: { color: "#d5e5ed", intensity: 0.8, elevation: 55, azimuth: -42, shadowStrength: 0.9 },
    sky: { zenith: "#677b86", horizon: "#939e9d", ground: "#57554b", clouds: 0.8, cloud: "#b3c0c2", glow: "#d8ded7" },
    // On the roof; closer in below ground (src/render/fort.ts).
    fog: { start: 60, end: 205 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.91, tint: "#f2f0e7" },
    // Lifted 2026-12-06 (Cody: "too dark"): the shade stays cool and the lamps
    // still pool, but the far end of a gallery reads.
    vignette: 0.2,
    exposure: 1.1,
    ambient: 1.1,
    heightFog: null,
  },
  // Inside the fort: still air.
  wind: { strength: 0, gust: 0, toward: 0 },
  // Inside Fort Vaux there is no open ground; its few yards get rubble.
  scatter: [stones("#b3ab98", "#8f8878", "stone", 0.3), brass(0.06), tins("#66625a", "#6e4c32"), fragments(0.06)],
  briefing: () => ({
    story: "Fort Vaux, 1916. The Germans are on the roof. The French hold the tunnels and the water below.",
    attacker: "Germany",
  }),
};
