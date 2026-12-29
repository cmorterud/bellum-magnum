import type { MapCard } from "../map-card";
import { villageTraits } from "./traits";

export const village = {
  id: "village",
  name: "Mons 1914",
  setting: "Mons, Belgium · August 1914",
  factions: "Britain · Imperial Germany",
  description: "Storm the canal bridges, then fight through the city house by house. Germany attacks down three lanes.",
  size: 40,
  otherSize: 50,
  sizes: [12, 25, 40, 50],
  modes: ["attack", "hold", "domination", "ctf"],
  attacker: "red",
  gas: false,
  era: 1914,
  place: 5,
  // No publicTurn: online its room still stops for up to a second in some
  // battles (2026-12-29), so public battles pass it by until it keeps up.
  // Co-op squads and solo play keep it.
  pin: { sheet: "west", lon: 2.78, lat: 50.29, dx: -74, dy: 30, label: "left", place: "Artois" },
  ribbon: { name: "Mons 1914", stripes: ["#8b2e2a", "#2b4f7a", "#8b2e2a"] },
  traits: villageTraits,
} as const satisfies MapCard;
