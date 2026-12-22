import type { MapScene } from "../map-scene";

export const zeppelinScene: MapScene = {
  // Plain daylight for practice.
  // Dusk above a sea of cloud: a low sun warms the hull, the sky deepens overhead.
  look: {
    sun: { color: "#ffc48a", intensity: 1.25, elevation: 9, azimuth: -68, shadowStrength: 0.8 },
    sky: { zenith: "#3c4a74", horizon: "#e8a77e", ground: "#b98f87", clouds: 0.35, cloud: "#f2c3a1", glow: "#ffd29a" },
    // Clear air at height: the raid's other ships read out to 300 m and more.
    fog: { start: 170, end: 680 },
    grade: { brightness: 0, contrast: 1.06, saturation: 1.05, tint: "#fff1e2" },
    vignette: 0.26,
    exposure: 1.02,
    ambient: 1.1,
    farClip: 820,
    cloudSea: { top: "#f6d6bb", shade: "#9a7f88", scale: 2.4 },
    heightFog: null,
  },
  // On an airship's deck high above the cloud.
  wind: { strength: 0.85, gust: 0.4, toward: 90 },
  briefing: () => ({
    story:
      "French boarders hold the stern of a German airship adrift above the clouds; its crew holds the bow. Fight along the keel, the gallery through the gas cells and the walk along the top for both engine stations, the gun platforms and the bomb bay.",
  }),
};
