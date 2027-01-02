import type { MapCard } from "../map-card";
import { lastTrenchTraits } from "./traits";

export const lastTrench = {
  id: "last-trench",
  name: "Last Trench",
  setting: "Ypres salient · 1917, after dark",
  factions: "Britain · The dead",
  description: "The dead have got up, and there are hundreds of them. Hold out as long as you can.",
  size: 21,
  sizes: [21],
  modes: ["horde"],
  place: 14,
  gas: false,
  pin: { sheet: "west", lon: 2.93, lat: 50.872, dx: 6, dy: -84, label: "above", place: "Wieltje, east of Ypres" },
  weight: "heavy",
  ribbon: { name: "Last Trench", stripes: ["#1d2420", "#8fa07a", "#1d2420"] },
  traits: lastTrenchTraits,
} as const satisfies MapCard;
