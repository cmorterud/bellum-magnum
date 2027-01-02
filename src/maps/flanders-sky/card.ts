import type { MapCard } from "../map-card";
import { flandersSkyTraits } from "./traits";

export const flandersSky = {
  id: "flanders-sky",
  name: "The air over Flanders",
  setting: "Flanders · April 1918",
  factions: "Britain · Imperial Germany",
  description: "Fly a two-seat plane, alone or with up to three friends. Burn the balloons, bomb a train or an airfield, then fly home.",
  size: 2,
  sizes: [2],
  weight: "light",
  modes: ["mission"],
  artillery: false,
  gas: false,
  sky: true,
  place: 10,
  pin: { sheet: "west", lon: 3.05, lat: 50.72, dx: 62, dy: -26, label: "right", place: "Above the Lys" },
  front: "flanders",
  ribbon: { name: "Over Flanders 1918", stripes: ["#6f8fae", "#e9e4d6", "#a8261d"] },
  traits: flandersSkyTraits,
} as const satisfies MapCard;
