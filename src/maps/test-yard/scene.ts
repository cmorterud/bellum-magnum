import type { MapScene } from "../map-scene";

export const testYardScene: MapScene = {
  look: {
    sun: { color: "#ffe4b8", intensity: 1.55, elevation: 58, azimuth: -30, shadowStrength: 0.68 },
    sky: { zenith: "#8a979e", horizon: "#b4b1a3", ground: "#77725f", clouds: 0.55, cloud: "#c9c4b5", glow: "#f3e2bd" },
    fog: { start: 35, end: 115 },
    grade: { brightness: 0, contrast: 1, saturation: 0.9, tint: "#fff3e3" },
    vignette: 0.22,
    exposure: 1.08,
    ambient: 1.95,
  },
  wind: { strength: 0.32, gust: 0.26, toward: 135 },
};
