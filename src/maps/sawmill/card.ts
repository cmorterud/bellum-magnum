import type { MapCard } from "../map-card";
import { sawmillTraits } from "./traits";

export const sawmill = {
  id: "sawmill",
  name: "Sawmill Valley",
  setting: "Vosges · 1915",
  factions: "France · Imperial Germany",
  description:
    "A small mountain valley for capture the flag: one flag in each blockhouse, a ruined sawmill in the middle, and three ways home: the car, the sunken lane, or a sledge down the timber slide. Eight a side.",
  size: 8,
  sizes: [8, 12, 16],
  modes: ["ctf"],
  artillery: false,
  place: 7,
  publicTurn: 7,
  pin: { sheet: "west", lon: 7.07, lat: 48.01, dx: 40, dy: 44, label: "above", place: "The Vosges" },
  ribbon: { name: "Vosges 1915", stripes: ["#2f4a35", "#e2dccb", "#2f4a35"] },
  traits: sawmillTraits,
} as const satisfies MapCard;
