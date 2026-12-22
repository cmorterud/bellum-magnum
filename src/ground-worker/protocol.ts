// What the page and the ground worker say to each other (src/ground-worker/client.ts).
import type { Crater } from "../destruction";
import type { GroundCuts, GroundEdit, GroundMap, GroundPatch } from "../ground-work";

export type GroundRequest =
  /** A battlefield to keep a copy of; answered with `ready`. */
  | { type: "map"; battlefield: number; map: GroundMap; cuts: GroundCuts }
  /** All its cuts afresh, when the copy may have missed some. */
  | { type: "cuts"; cuts: GroundCuts }
  | { type: "change"; change: GroundEdit }
  | { type: "shape"; ticket: number; key: string; craters?: readonly Crater[] };

export type GroundAnswer = { type: "ready"; battlefield: number } | { type: "patch"; ticket: number; patch: GroundPatch };
