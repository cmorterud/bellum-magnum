import type { MapCard } from "../map-card";
import { trainingTraits } from "./traits";

export const training = {
  id: "training",
  name: "Training grounds",
  setting: "Field training camp",
  factions: "British, French & German equipment",
  description:
    "Basic training with Sergeant Hobbs, from your first step to your first assault in about seven minutes. Then a timed course of ten stations, and free practice with every weapon.",
  size: 4,
  modes: [],
  drills: ["Basic training", "Timed course", "Free practice"],
  pin: { sheet: "west", lon: 1.64, lat: 50.515, dx: -70, dy: -18, label: "left", place: "Étaples, the base depot" },
  traits: trainingTraits,
} as const satisfies MapCard;
