import type { MapCard } from "../map-card";
import { verdun } from "../verdun/card";
import { souvilleTraits } from "./traits";

export const souville = {
  id: "souville",
  name: "Verdun: the last fort",
  setting: verdun.setting,
  factions: verdun.factions,
  description: "The end of Verdun, for phones. Germany attacks through the wood to the gate of Fort Souville.",
  size: 8,
  sizes: [8, 12],
  phone: true,
  modes: ["attack", "domination", "ctf"],
  attacker: "red",
  pin: verdun.pin,
  front: "verdun",
  traits: souvilleTraits,
} as const satisfies MapCard;
