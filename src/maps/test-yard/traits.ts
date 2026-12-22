import type { MapTraits } from "../../map-traits";

// The graybox range: played by address only, so it has traits and a scene but no card.
export const testYardTraits: MapTraits = {
  testRange: true,
  armies: { blue: "trainingBlue", red: "trainingRed" },
  mortars: false,
  landmark: { boxes: "", label: "THE WORKS" },
};
