import type { MapCard } from "../map-card";
import { flandersSkyTraits } from "./traits";

export const flandersSky = {
  id: "flanders-sky",
  name: "The air over Flanders",
  setting: "Flanders · April 1918",
  factions: "Britain · Imperial Germany",
  description:
    "Two of you in one Bristol Fighter at first light: one flies, one mans the gun in the back. Cross the lines, burn three balloons, bomb an ammunition train and bring her home. A mission for one or two.",
  size: 2,
  sizes: [2],
  modes: ["mission"],
  artillery: false,
  gas: false,
  sky: true,
  place: 10,
  pin: { sheet: "west", lon: 3.05, lat: 50.72, dx: 62, dy: -26, label: "right", place: "Above the Lys" },
  ribbon: { name: "Over Flanders 1918", stripes: ["#6f8fae", "#e9e4d6", "#a8261d"] },
  traits: flandersSkyTraits,
} as const satisfies MapCard;
