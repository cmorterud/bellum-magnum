import type { MapCard } from "../map-card";
import { fortVauxTraits } from "./traits";

export const fortVaux = {
  id: "fort-vaux",
  name: "Fort Vaux",
  setting: "Verdun · 1916",
  factions: "France · Imperial Germany",
  description: "Fight through flooded chambers, vaulted galleries and a breached court for five flags. No artillery.",
  roster: "Indoor",
  size: 6,
  sizes: [4, 6],
  modes: ["domination"],
  artillery: false,
  gas: false,
  fort: true,
  place: 9,
  pin: { sheet: "west", lon: 5.47, lat: 49.2, dx: 62, dy: 34, label: "right", place: "Fort Vaux, Verdun" },
  ribbon: { name: "Fort Vaux 1916", stripes: ["#5d6a73", "#7d96a3", "#5d6a73"] },
  traits: fortVauxTraits,
} as const satisfies MapCard;
