import type { MapCard } from "../map-card";
import { stEloiTraits } from "./traits";

export const stEloi = {
  id: "st-eloi",
  name: "St Eloi Craters",
  setting: "South of Ypres · 1916",
  factions: "Britain · Imperial Germany",
  description: "Seven craters in the dark. Your map only shows what your side last saw. Few flares, no artillery.",
  size: 16,
  sizes: [8, 12, 16],
  weight: "light",
  modes: ["domination", "ctf"],
  artillery: false,
  place: 6,
  publicTurn: 6,
  pin: { sheet: "west", lon: 2.885, lat: 50.81, dx: -82, dy: 40, label: "left", place: "St Eloi, south of Ypres" },
  front: "flanders",
  ribbon: { name: "St Eloi 1916", stripes: ["#1f2633", "#8a8a52", "#1f2633"] },
  traits: stEloiTraits,
} as const satisfies MapCard;
