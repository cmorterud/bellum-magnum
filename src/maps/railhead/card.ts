import type { MapCard } from "../map-card";
import { railheadTraits } from "./traits";

export const railhead = {
  id: "railhead",
  name: "Railhead",
  setting: "Bapaume · March 1918",
  factions: "Britain · Imperial Germany",
  description: "A tiny train yard. Wagons move and one flag rides on them. Five flags.",
  roster: "Close quarters",
  size: 6,
  sizes: [6, 10],
  weight: "light",
  modes: ["domination", "ctf"],
  artillery: false,
  place: 8,
  publicTurn: 8,
  pin: { sheet: "west", lon: 2.85, lat: 50.1, dx: 52, dy: 18, label: "right", place: "Bapaume" },
  front: "somme",
  ribbon: { name: "Bapaume railhead 1918", stripes: ["#3d3a36", "#b0612f", "#3d3a36"] },
  traits: railheadTraits,
} as const satisfies MapCard;
