import type { MapCut } from "./map-cut";

/** The piece of Verdun this is: from Souville's wall to just past Thiaumont's pit, with 8 m less at either side. */
export const souvilleCut: MapCut = { x: -64, width: 208, depth: 144, play: { width: 176, depth: 112 }, keep: "souville-gate" };
