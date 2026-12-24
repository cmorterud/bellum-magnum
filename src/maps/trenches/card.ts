import type { MapCard } from "../map-card";
import { trenchesTraits } from "./traits";

export const trenches = {
  id: "trenches",
  name: "Ypres",
  setting: "Ypres salient · August 1917",
  factions: "Britain · Imperial Germany",
  description:
    "Frezenberg, east of Ypres: a flooded valley to cross by duckboard or by wading, then farm pillboxes. Britain attacks in three phases; domination fights for seven flags.",
  size: 40,
  otherSize: 50,
  sizes: [12, 25, 40, 50],
  modes: ["attack", "hold", "domination", "ctf"],
  attacker: "blue",
  place: 3,
  publicTurn: 2,
  pin: { sheet: "west", lon: 2.957, lat: 50.866, dx: 50, dy: -58, label: "right", place: "Frezenberg, east of Ypres" },
  ribbon: { name: "Ypres 1917", stripes: ["#5a4a30", "#8a8a52", "#5a4a30"] },
  traits: trenchesTraits,
} as const satisfies MapCard;
