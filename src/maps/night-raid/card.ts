import type { MapCard } from "../map-card";
import { nightRaidTraits } from "./traits";

export const nightRaid = {
  id: "night-raid",
  name: "Ypres at night",
  setting: "Ypres salient · 1917",
  factions: "Britain · Imperial Germany",
  description: "Slip into the German trench at night. Cut the wire, take the plans, bring everyone home.",
  size: 50,
  sizes: [12, 25, 50],
  weight: "heavy",
  modes: ["mission"],
  place: 12,
  pin: { sheet: "west", lon: 2.885, lat: 50.851, dx: -48, dy: -66, label: "left", place: "The Ypres salient" },
  front: "flanders",
  ribbon: { name: "Ypres night raid 1917", stripes: ["#1f2633", "#8a8a52", "#1f2633"] },
  traits: nightRaidTraits,
} as const satisfies MapCard;
