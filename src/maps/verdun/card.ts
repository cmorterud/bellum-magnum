import type { MapCard } from "../map-card";
import { verdunTraits } from "./traits";

export const verdun = {
  id: "verdun",
  name: "Verdun sector",
  setting: "Verdun · June 1916",
  factions: "France · Imperial Germany",
  description:
    "Fleury and Thiaumont under a phosgene barrage: cratered woods, seven flags and the Thiaumont crossroads at the center. Germany attacks in four phases, to the gate of Fort Souville.",
  size: 40,
  otherSize: 50,
  sizes: [12, 25, 40, 50],
  modes: ["attack", "hold", "domination", "ctf"],
  attacker: "red",
  place: 2,
  publicTurn: 3,
  pin: { sheet: "west", lon: 5.43, lat: 49.19, dx: -58, dy: 56, label: "below", place: "Fleury, before Verdun" },
  ribbon: { name: "Verdun 1916", stripes: ["#7d96a3", "#8b2e2a", "#7d96a3"] },
  traits: verdunTraits,
} as const satisfies MapCard;
