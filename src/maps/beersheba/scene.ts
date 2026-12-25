import { brass, stones, tuft } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const beershebaScene: MapScene = {
  // The last hour of the day: a low red-gold sun straight ahead of the riders,
  // long shadows running back at them, and the dust hanging in it.
  look: {
    sun: { color: "#ffc27a", intensity: 2.1, elevation: 13, azimuth: -90, shadowStrength: 0.74 },
    sky: { zenith: "#5f7fae", horizon: "#f3c58d", ground: "#a58a62", clouds: 0.3, cloud: "#ffd9b0", glow: "#ffb765" },
    fog: { start: 260, end: 1350 },
    grade: { brightness: 0.01, contrast: 1.07, saturation: 1, tint: "#fff0dc" },
    vignette: 0.22,
    exposure: 1.04,
    ambient: 1.55,
    farClip: 1500,
    ground: { cover: 0.34, green: "#8c7b4c", straw: "#b89f68" },
  },
  // The evening wind off the sea, into the riders' faces.
  wind: { strength: 0.42, gust: 0.35, toward: 80 },
  scatter: [tuft("#8f7f4e", "#c6b072", 0.7), stones("#bfa67c", "#96805c"), brass()],
  briefing: () => ({
    story:
      "Beersheba, October 1917. The horses have had no water for two days. The only wells are behind the enemy trenches. The sun is going down, so there is one way left: charge.",
  }),
};
