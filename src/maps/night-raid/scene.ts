import { tuft, clods, fragments, brass, tins, stakes } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const nightRaidScene: MapScene = {
  // A moonless, overcast night. The sky gives almost nothing: unlit ground is
  // black beyond what the eye makes out at about fifteen meters. Fog stays
  // far, so ground lit by a lamp, a flare or a burst shows at any distance.
  look: {
    sun: { color: "#a9c0ea", intensity: 0.16, elevation: 48, azimuth: -40, shadowStrength: 0 },
    sky: { zenith: "#1c2536", horizon: "#0b0f15", ground: "#07090c", clouds: 0.7, cloud: "#161d2a", glow: "#141b28" },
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
    story:
      "Ypres after dark. You can see about fifteen meters; beyond that, only what a lamp, a flare or a shell burst shows. Capture the flags and hold them to score.",
  }),
};
