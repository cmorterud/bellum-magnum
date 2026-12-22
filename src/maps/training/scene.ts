import { tuft, stones, brass, stakes } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const trainingScene: MapScene = {
  // Full, even daylight (2026-12-06): a stronger sky fill and a lighter
  // ground bounce so shaded berm faces and walls don't read as lit by one lamp.
  look: {
    sun: { color: "#fff0d6", intensity: 1.45, elevation: 50, azimuth: -35, shadowStrength: 0.68 },
    sky: { zenith: "#7c98b4", horizon: "#c3c7c1", ground: "#7d7a66", clouds: 0.45, cloud: "#e6e6df", glow: "#fbeed5" },
    fog: { start: 50, end: 170 },
    grade: { brightness: 0.01, contrast: 1, saturation: 1, tint: "#ffffff" },
    vignette: 0.16,
    exposure: 1.1,
    ambient: 2.1,
  },
  wind: { strength: 0.36, gust: 0.24, toward: 70 },
  scatter: [tuft("#5b6c42", "#95a066"), stones("#9a9384", "#77705f"), brass(0.05), stakes(0.012)],
};
