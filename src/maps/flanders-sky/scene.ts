import type { MapScene } from "../map-scene";

export const flandersSkyScene: MapScene = {
  // First light over Flanders: a low sun in the pilot's eyes on the way out,
  // long clear air, and the far country going into haze. Drawn by src/flight/view.ts.
  look: {
    sun: { color: "#ffd9a6", intensity: 1.75, elevation: 17, azimuth: 62, shadowStrength: 0.72 },
    sky: { zenith: "#5478a8", horizon: "#e9cfb0", ground: "#8c8a72", clouds: 0.42, cloud: "#fbe3c8", glow: "#ffd7a0" },
    fog: { start: 750, end: 4100 },
    grade: { brightness: 0, contrast: 1.06, saturation: 1.05, tint: "#fff4e6" },
    vignette: 0.24,
    exposure: 1.05,
    ambient: 1.85,
    farClip: 4600,
    heightFog: null,
  },
  wind: { strength: 0.5, gust: 0.3, toward: 80 },
  briefing: () => ({
    story:
      "First light over the Lys, April 1918. The German armies are pushing for the Channel ports, and their balloons see every road behind our lines. One Bristol Fighter goes over to put that right.",
  }),
};
