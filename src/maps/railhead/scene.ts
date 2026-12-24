import { stones, splinters, brass, tins, fragments } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";

export const railheadScene: MapScene = {
  // Late afternoon in March over the goods yard: a pale sun low behind the
  // sheds, a coal-smoke haze and long shadows down the sidings. Kept to the
  // daylight balance (shadows near 0.7 over a full sky fill) so the gaps
  // between wagons read at a glance.
  look: {
    sun: { color: "#ffd8a8", intensity: 1.35, elevation: 24, azimuth: -60, shadowStrength: 0.68 },
    sky: { zenith: "#75879a", horizon: "#c2b9a6", ground: "#5e584c", clouds: 0.6, cloud: "#d6cdbd", glow: "#f6d7aa" },
    fog: { start: 40, end: 150 },
    grade: { brightness: 0.01, contrast: 1.04, saturation: 0.86, tint: "#fff2e2" },
    vignette: 0.24,
    exposure: 1.1,
    ambient: 1.95,
  },
  // A walled yard: the wind comes over the sheds in fits.
  wind: { strength: 0.28, gust: 0.3, toward: 100 },
  // A goods yard: cinders, coal, spent cases and broken box lids.
  scatter: [
    stones("#4a4744", "#2f2d2b", "stone", 0.5),
    splinters("#7a6449", 0.08),
    brass(0.08),
    tins("#5f5d58", "#6e4c32"),
    fragments(0.04),
  ],
  briefing: () => ({
    story:
      "Bapaume, March 1918. Britain and Imperial Germany fight over a walled railway goods yard, 44 meters across. The yard is still at work: when an engine whistles its wagons are about to move, so keep off the rails. Hold the gates at either end, your own siding and the flag that rides the shell trolley. You come back at whichever corner of your end is furthest from the enemy.",
  }),
};
