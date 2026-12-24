import type { MapCard } from "../map-card";
import { springOffensiveTraits } from "./traits";

export const springOffensive = {
  id: "spring-offensive",
  name: "Spring Offensive",
  setting: "St. Quentin · March 1918",
  factions: "Britain · Imperial Germany",
  description:
    "Britain's defence in depth in morning fog: forward-zone redoubts, a battle zone round a ruined village and brickworks, a rear zone at the railhead, and a tank lane. Germany storms all three zones; domination fights for ten flags from the railhead to the German support line.",
  size: 40,
  otherSize: 64,
  sizes: [16, 32, 40, 64],
  modes: ["attack", "hold", "domination", "ctf", "mission"],
  attacker: "red",
  place: 1,
  publicTurn: 1,
  pin: { sheet: "west", lon: 3.287, lat: 49.848, dx: -70, dy: 50, label: "below", place: "St. Quentin" },
  ribbon: { name: "St Quentin 1918", stripes: ["#4e5a3a", "#c7b24a", "#4e5a3a"] },
  traits: springOffensiveTraits,
} as const satisfies MapCard;
