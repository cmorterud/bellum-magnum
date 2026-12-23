import type { MapCard } from "../map-card";
import { villageTraits } from "./traits";

export const village = {
  id: "village",
  name: "Nimy, Mons 1914",
  setting: "Nimy, Mons · August 1914",
  factions: "Britain · Imperial Germany",
  description:
    "The Mons–Condé canal at Nimy: the railway bridge, swing bridge and lock, Nimy church and the town square, back to Mons station and the slag heap. Germany attacks across the canal down three lanes, over the bridges, the lock and two moored barges. No gas.",
  size: 40,
  otherSize: 50,
  sizes: [12, 25, 40, 50],
  modes: ["attack", "hold", "domination", "ctf"],
  attacker: "red",
  gas: false,
  era: 1914,
  place: 5,
  publicTurn: 5,
  pin: { sheet: "west", lon: 2.78, lat: 50.29, dx: -74, dy: 30, label: "left", place: "Artois" },
  ribbon: { name: "Mons 1914", stripes: ["#8b2e2a", "#2b4f7a", "#8b2e2a"] },
  traits: villageTraits,
} as const satisfies MapCard;
