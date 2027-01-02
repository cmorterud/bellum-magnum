import { brass, clods, fragments, stakes, tins, tuft } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const lastTrenchScene: MapScene = {
  // A sick green moon low over the field behind the horde, so that hundreds of
  // heads stand out against the sky before a flare shows what they are. Lighter
  // than the raid at night (src/maps/night-raid/scene.ts), with a pale mist low
  // over the far half of the field: they come out of it as black shapes.
  look: {
    sun: { color: "#b4cfae", intensity: 0.6, elevation: 17, azimuth: 78, shadowStrength: 0.25 },
    sky: { zenith: "#14211f", horizon: "#6f8a78", ground: "#0a0d0b", clouds: 0.62, cloud: "#26332d", glow: "#a3c295" },
    moonlit: { rim: "#a5c0a0", stars: 0.6 },
    fog: { start: 26, end: 104 },
    grade: { brightness: 0, contrast: 1.06, saturation: 0.66, tint: "#d3e6cf" },
    vignette: 0.42,
    exposure: 1.14,
    ambient: 1.5,
    flare: 0.42,
    farClip: 420,
    atmosphere: { fieldMist: 0.16, trenchMist: 0.1 },
    nightVision: { color: "#b3c9ae", intensity: 1.9, range: 30 },
  },
  wind: { strength: 0.2, gust: 0.16, toward: 250 },
  scatter: [tuft("#4d5536", "#7a7c4f", 1.1), clods("#3b3228", "#463b2e"), fragments(), brass(), tins(), stakes(0.022)],
  skyline: "cloth-hall",
  briefing: () => ({
    story:
      "Ypres, 1917, after dark. The dead of three years are getting up out of the mud. Hold the trench. When it falls, run for the next one.",
  }),
};
