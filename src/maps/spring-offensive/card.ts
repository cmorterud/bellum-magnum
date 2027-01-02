import type { MapCard } from "../map-card";
import { springOffensiveTraits } from "./traits";

export const springOffensive = {
  id: "spring-offensive",
  name: "Spring Offensive",
  setting: "St. Quentin · March 1918",
  factions: "Britain · Imperial Germany",
  description: "Germany attacks out of the fog. Trenches, a ruined village and tanks.",
  size: 40,
  otherSize: 64,
  ordersSize: 24,
  sizes: [16, 24, 32, 40, 64],
  weight: "heavy",
  modes: ["attack", "hold", "domination", "orders", "ctf", "mission"],
  attacker: "red",
  place: 1,
  publicTurn: 1,
  pin: { sheet: "west", lon: 3.287, lat: 49.848, dx: -70, dy: 50, label: "below", place: "St. Quentin" },
  front: "somme",
  ribbon: { name: "St Quentin 1918", stripes: ["#4e5a3a", "#c7b24a", "#4e5a3a"] },
  traits: springOffensiveTraits,
} as const satisfies MapCard;
