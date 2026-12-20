import type { V3, Vec } from "./vec";

// What the engine asks of a game's solid world: slide a body along a move,
// and how far a ray gets before something stops it. A game's own world
// (src/collision-world.ts here) adds whatever it needs on top, such as
// swapping maps or taking destruction changes.
export interface Collider {
  /** Where a body starting at `from` ends up after trying to move by `delta` (sliding along what it meets). */
  move(from: Vec, delta: Vec): Vec;
  /** The nearest obstruction along the segment, as a fraction from 0 (at `from`) to 1 (clear). */
  ray(from: V3, to: V3): number;
}
