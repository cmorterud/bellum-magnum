import { tuft, clods, fragments, brass, tins, stakes } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const nightRaidScene: MapScene = {
  // A low moon behind broken cloud. It lights the sky and the water and rims what
  // stands against them; unlit ground stays black beyond what the eye makes out at
  // about fifteen meters, as src/night.ts rules it. Fog stays far, so ground lit by a
  // lamp, a flare or a burst shows at any distance.
  look: {
    sun: { color: "#a9c0ea", intensity: 0.2, elevation: 21, azimuth: -40, shadowStrength: 0 },
    sky: { zenith: "#16233a", horizon: "#0d141f", ground: "#07090c", clouds: 0.56, cloud: "#1c2738", glow: "#8ea6cf" },
    moonlit: { rim: "#93a9cc", stars: 1 },
    fog: { start: 60, end: 260 },
    grade: { brightness: 0, contrast: 1.04, saturation: 0.6, tint: "#c8d8f6" },
    vignette: 0.45,
    exposure: 1.4,
    ambient: 1.0,
    farClip: 420,
    atmosphere: { fieldMist: 0.03, trenchMist: 0.03 },
    nightVision: { color: "#a9bfe6", intensity: 1.5, range: 21 },
  },
  // A night raid: a light, steady night air.
  wind: { strength: 0.22, gust: 0.12, toward: 110 },
  // Frezenberg, 1917: trodden Flanders clay; grass only on the rear ground.
  scatter: [tuft("#4d5536", "#7a7c4f", 1.1), clods("#3b3228", "#463b2e"), fragments(), brass(), tins(), stakes(0.022)],
  briefing: () => ({
    story: "Ypres after dark. You can't see far, even by the moon. Lamps, flares and shell bursts light the way.",
  }),
};
