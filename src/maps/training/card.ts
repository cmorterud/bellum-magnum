import type { MapCard } from "../map-card";
import { trainingTraits } from "./traits";

export const training = {
  id: "training",
  name: "Training grounds",
  setting: "Field training camp",
  factions: "British, French & German equipment",
  description: "Learn to play in about 8 minutes. Then beat your time through the shoot house.",
  size: 4,
  modes: [],
  drills: ["Basic training", "Shoot house", "Free practice"],
  pin: { sheet: "west", lon: 1.64, lat: 50.515, dx: -70, dy: -18, label: "left", place: "Étaples, the base depot" },
  traits: trainingTraits,
} as const satisfies MapCard;
