import { tuft, clods, fragments, brass, tins, stakes } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const trenchesScene: MapScene = {
  // Cold grey dawn over no man's land: a low warm sun under a heavy cloud
  // deck, long shadows, mist lying in the field and pooled in the trenches.
  look: {
    sun: { color: "#f2c9a0", intensity: 1.15, elevation: 14, azimuth: 70, shadowStrength: 0.6 },
    sky: { zenith: "#66758a", horizon: "#aab0b3", ground: "#47483f", clouds: 0.85, cloud: "#959aa0", glow: "#efc497" },
    // Long enough to layer the distant woods, ruins and balloons into the haze.
    fog: { start: 30, end: 280 },
    // Tuned on a real GPU, which renders shade far darker than CI's software
    // renderer: a Blue player faces east into this sun, at banks lit only by
    // the sky. Ambient this high keeps them readable; the sky does the mood.
    grade: { brightness: 0, contrast: 1.06, saturation: 0.78, tint: "#e4ecf3" },
    vignette: 0.36,
    exposure: 1.1,
    ambient: 1.9,
    farClip: 420,
    atmosphere: { fieldMist: 0.2, trenchMist: 0.16 },
    ground: { cover: 0.3, green: "#5c6038", straw: "#8b8258", setts: "#7d7a73" },
  },
  rainLook: {
    sun: { color: "#d3d2cc", intensity: 0.8, elevation: 30, azimuth: 70, shadowStrength: 0.22 },
    sky: { zenith: "#4c5560", horizon: "#8a9196", ground: "#3c3d37", clouds: 1, cloud: "#6f767c", glow: "#a5abae" },
    fog: { start: 14, end: 190 },
    grade: { brightness: 0, contrast: 1.05, saturation: 0.76, tint: "#eaeceb" },
    vignette: 0.38,
    exposure: 1.2,
    ambient: 2.35,
    farClip: 420,
    atmosphere: { fieldMist: 0.2, trenchMist: 0.16 },
    ground: { cover: 0.3, green: "#50552f", straw: "#7b734c", setts: "#6c6a65" },
  },
  // Frezenberg, August 1917: overcast and windless for days, water stood.
  wind: { strength: 0.16, gust: 0.14, toward: 64 },
  // Frezenberg, 1917: trodden Flanders clay; grass only on the rear ground.
  scatter: [tuft("#4d5536", "#7a7c4f", 1.1), clods("#3b3228", "#463b2e"), fragments(), brass(), tins(), stakes(0.022)],
  skyline: "cloth-hall",
  briefing: (flags) => ({
    story:
      "Frezenberg, east of Ypres, 16 August 1917. British battalions go over the top across the flooded Hanebeek toward the German pillboxes at Beck House and Borry Farm. Use smoke and advancing squads. Step down when pinned.",
    attacker: "Britain",
    attack:
      "Britain storms the German front trench (Potsdam and Vampir), then the pillboxes at Beck House and Borry Farm, then the Frezenberg ridge.",
    hold: `${flags} flags, from the British reserve line at Wieltje to the Frezenberg ridge.`,
  }),
};
