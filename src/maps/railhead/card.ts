import type { MapCard } from "../map-card";
import { railheadTraits } from "./traits";

export const railhead = {
  id: "railhead",
  name: "Railhead",
  setting: "Bapaume · March 1918",
  factions: "Britain · Imperial Germany",
  description:
    "A walled railway goods yard: two sidings of wagons and a shell dump in a 44 m square. Constant close-quarters fighting for five flags. No artillery.",
  roster: "Close quarters",
  size: 6,
  sizes: [6, 10],
  modes: ["domination", "ctf"],
  artillery: false,
  place: 8,
  publicTurn: 8,
  pin: { sheet: "west", lon: 2.85, lat: 50.1, dx: 52, dy: 18, label: "right", place: "Bapaume" },
  ribbon: { name: "Bapaume railhead 1918", stripes: ["#3d3a36", "#b0612f", "#3d3a36"] },
  traits: railheadTraits,
} as const satisfies MapCard;
