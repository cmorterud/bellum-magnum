import { tuft, cushions, rocks, stones, brass, tins, fragments, splinters } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const gallipoliScene: MapScene = {
  // Midday in August at Anzac: a hard, high sun bleaching the scrub and the
  // sandstone, short black shadows, a pale sky and glare off the sea.
  look: {
    sun: { color: "#fff0d4", intensity: 2.05, elevation: 64, azimuth: -60, shadowStrength: 0.92 },
    sky: { zenith: "#6d93c2", horizon: "#e8dfc8", ground: "#7a6f56", clouds: 0.1, cloud: "#f6eedd", glow: "#fff2d2" },
    fog: { start: 70, end: 340 },
    grade: { brightness: 0.02, contrast: 1.1, saturation: 0.86, tint: "#fff6e6" },
    vignette: 0.22,
    exposure: 1.06,
    ambient: 1.3,
    farClip: 440,
  },
  skyline: "dardanelles",
  // Anzac, August 1915: the afternoon sea breeze off the Aegean.
  wind: { strength: 0.58, gust: 0.42, toward: 95 },
  // Anzac, August 1915: dry sandstone ridges, bleached grass, jam tins.
  scatter: [
    tuft("#8c7d4c", "#c2ad72", 1.7, [0.8, 1.6]),
    cushions("#6c7148", "#94835c", 0.6),
    rocks("#b8a27a", "#94805e", 0.05),
    stones("#b39a72", "#8c7556"),
    brass(),
    tins("#7c7466", "#9a6b3a", 0.035),
    fragments(0.03),
    splinters("#7d6a4c", 0.05),
  ],
  briefing: () => ({
    story:
      "Gallipoli, August 1915. The ANZACs climb from the beach. The Ottoman army holds the hills. The cliffs are too steep to climb, so use the gullies.",
    attacker: "ANZAC",
  }),
};
