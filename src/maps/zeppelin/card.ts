import type { MapCard } from "../map-card";
import { zeppelinTraits } from "./traits";

export const zeppelin = {
  id: "zeppelin",
  name: "Zeppelin",
  setting: "Western Front · 1917",
  factions: "France · Imperial Germany",
  description:
    "Board a German airship adrift above the clouds at dusk. Fight along its keel, gallery and top walk for both engine stations, the bomb bay and the gun platforms out on the hull, while French scouts attack the raid. No artillery.",
  roster: "Airship",
  size: 8,
  sizes: [5, 8],
  modes: ["domination", "mission"],
  artillery: false,
  sky: true,
  place: 11,
  pin: { sheet: "west", lon: 4.2, lat: 49.62, dx: 52, dy: -84, label: "right", place: "Above the Western Front" },
  ribbon: { name: "Airship L 49 1917", stripes: ["#3a4655", "#c9cfd4", "#3a4655"] },
  traits: zeppelinTraits,
} as const satisfies MapCard;
