import type { MapCard } from "../map-card";
import { gallipoliTraits } from "./traits";

export const gallipoli = {
  id: "gallipoli",
  name: "Gallipoli",
  setting: "Anzac · August 1915",
  factions: "ANZAC · Ottoman Empire",
  description:
    "Climb from the beach through scrub gullies to Lone Pine, Quinn's Post, the Nek and the summit of Chunuk Bair, 45 m above the sea. Eight flags in five phases; no gas, no tanks.",
  size: 40,
  otherSize: 50,
  sizes: [16, 32, 40, 50, 64],
  modes: ["attack", "hold", "domination"],
  attacker: "blue",
  gas: false,
  place: 4,
  publicTurn: 4,
  pin: { sheet: "east", lon: 26.28, lat: 40.24, dx: -52, dy: -36, label: "above", place: "Anzac Cove" },
  ribbon: { name: "Gallipoli 1915", stripes: ["#c8a25a", "#2b4f7a", "#c8a25a"] },
  traits: gallipoliTraits,
} as const satisfies MapCard;
