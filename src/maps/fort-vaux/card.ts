import type { MapCard } from "../map-card";
import { fortVauxTraits } from "./traits";

export const fortVaux = {
  id: "fort-vaux",
  name: "Fort Vaux",
  setting: "Verdun · 1916",
  factions: "France · Imperial Germany",
  description: "Fight from the roof, through lamp-lit tunnels, down to a dark cistern. Shoot out lamps. Block tunnels with sandbags.",
  size: 12,
  sizes: [6, 12, 16],
  weight: "light",
  modes: ["attack", "domination"],
  attacker: "red",
  artillery: false,
  gas: false,
  fort: true,
  place: 9,
  pin: { sheet: "west", lon: 5.47, lat: 49.2, dx: 62, dy: 34, label: "right", place: "Fort Vaux, Verdun" },
  front: "verdun",
  ribbon: { name: "Fort Vaux 1916", stripes: ["#5d6a73", "#7d96a3", "#5d6a73"] },
  traits: fortVauxTraits,
} as const satisfies MapCard;
