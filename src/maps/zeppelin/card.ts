import type { MapCard } from "../map-card";
import { zeppelinTraits } from "./traits";

export const zeppelin = {
  id: "zeppelin",
  name: "Zeppelin",
  setting: "Western Front · 1917",
  factions: "France · Imperial Germany",
  description: "Fight inside and under a German airship. It leans into cloud, and its middle deck catches fire.",
  roster: "Airship",
  size: 8,
  sizes: [5, 8],
  weight: "light",
  modes: ["domination", "mission"],
  artillery: false,
  sky: true,
  place: 11,
  pin: { sheet: "west", lon: 4.2, lat: 49.62, dx: 52, dy: -84, label: "right", place: "Above the Western Front" },
  front: "champagne",
  ribbon: { name: "Airship L 49 1917", stripes: ["#3a4655", "#c9cfd4", "#3a4655"] },
  traits: zeppelinTraits,
} as const satisfies MapCard;
