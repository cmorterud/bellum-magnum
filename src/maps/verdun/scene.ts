import { tuft, stones, splinters, fragments, brass, tins } from "../../scatter-kinds";
import type { MapScene } from "../map-scene";
import { souvilleGate } from "./gate";

export const verdunScene: MapScene = {
  // Dawn, 23 June 1916 (proposal item 5, 2026-12-09): the attack goes in at
  // first light. A low sun over the German side warms the mist through the
  // woods, which lifts as it climbs; the trees cast long shadows west.
  look: {
    sun: { color: "#ffdcb8", intensity: 1.25, elevation: 10, azimuth: 70, shadowStrength: 0.56 },
    sky: { zenith: "#7f90a4", horizon: "#dccbb0", ground: "#585f4c", clouds: 0.55, cloud: "#e4d6c4", glow: "#ffd7a4" },
    // Long enough to fold the far hills, woods and the fort's ridge into the haze.
    fog: { start: 45, end: 260 },
    // The dawn mist close in at the whistle, thinning over the first five minutes.
    fogLift: { start: 14, end: 120, seconds: 300 },
    grade: { brightness: 0.02, contrast: 1.06, saturation: 0.98, tint: "#fbf7ee" },
    vignette: 0.28,
    exposure: 1.2,
    ambient: 1.55,
    farClip: 400,
    // Ten minutes of the morning: the sun climbs out of the mist and whitens.
    sunPath: { seconds: 600, elevation: 27, azimuth: 78, intensity: 1.3, color: "#f5ebdc", shadowStrength: 0.68 },
    // Mist lies thick through the woods and pools in the trenches.
    atmosphere: { fieldMist: 0.26, trenchMist: 0.2, fieldWidth: 132 },
    // Coarse woodland grass and moss, only where the shelling left any.
    ground: { cover: 0.68, green: "#56613a", straw: "#827d55" },
  },
  // Fleury, June 1916: a warm summer breeze through the stripped wood.
  wind: { strength: 0.42, gust: 0.32, toward: 120 },
  // Fleury, June 1916: limestone, splintered wood and iron everywhere.
  scatter: [
    tuft("#5c6a3a", "#8f8755", 2.2),
    stones("#968e7b", "#7d7566"),
    splinters("#7a6449"),
    fragments(0.08),
    brass(),
    tins("#6c6a60", "#7a5a3c"),
  ],
  skyline: "douaumont",
  // Souville itself: what the attack has been going for since Thiaumont.
  monuments: [{ kind: "fort-gate", ...souvilleGate }],
  briefing: (flags) => ({
    story:
      "Verdun, 23 June 1916. Under a phosgene barrage, Imperial Germany pushes west through the shattered woods from Fort Douaumont toward Fort Souville.",
    attacker: "Germany",
    attack:
      "Germany storms the French forward positions (the Thiaumont work and the Quatre Cheminées shelter), then the village of Fleury and the Poudrière, then the living wood behind the French trenches (Chapitre Wood and the Sainte-Fine crossroads), and last the gate of Fort Souville.",
    hold: `${flags} flags through the whole wood, from the glacis of Fort Souville in the French rear, through Fleury, Chapitre Wood and the Thiaumont work, to Caillette Wood in the German rear.`,
  }),
};
