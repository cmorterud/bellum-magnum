import type { MapCard } from "../map-card";
import { beershebaTraits } from "./traits";

export const beersheba = {
  id: "beersheba",
  name: "Beersheba",
  setting: "Palestine · October 1917",
  factions: "ANZAC · Ottoman Empire",
  description: "Ride in a cavalry charge of a hundred horses. Jump the trenches, stop the guns and save the wells.",
  size: 32,
  sizes: [32],
  modes: ["mission"],
  artillery: false,
  gas: false,
  place: 13,
  pin: { sheet: "east", lon: 34.79, lat: 31.25, dx: -46, dy: -40, label: "above", place: "Beersheba" },
  front: "east",
  ribbon: { name: "Beersheba 1917", stripes: ["#c9a45c", "#7b2f2a", "#e8dcc0"] },
  traits: beershebaTraits,
} as const satisfies MapCard;
