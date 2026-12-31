import type { MapTraits } from "../../map-traits";
import { springFlagJobs } from "./flag-jobs";
import { springGunCars } from "./gun-cars";

export const springOffensiveTraits: MapTraits = {
  armies: { blue: "british", red: "german" },
  ground: "chalk",
  brick: true,
  gentleStart: true,
  mission: "eye-in-the-sky",
  tanks: true,
  gunCars: springGunCars,
  flagJobs: springFlagJobs,
  // As the page draws it (scene.ts): some 45 m at the whistle, open country after three minutes.
  fog: { from: { start: 4, end: 55 }, to: { start: 40, end: 300 }, seconds: 180 },
  front: true,
  coverPosts: true,
  country: "old-battlefield",
  landmark: { boxes: "so-church-tower", label: "THE CHURCH" },
};
