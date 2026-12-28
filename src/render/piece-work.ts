// Pieces of houses that a blast damaged, drawn anew over the next frames.
// One shell can crack twenty or thirty: making them all took 18 to 25 ms of
// the frame it landed in (Mons, 2026-12-28). The rules and the page's ground
// already know the damage; until a piece's turn it looks as it did, behind
// the flash of the burst.
import type { Destructible } from "../destruction";
import type { Renderer } from "../rendering";
import { battlePerformance } from "../engine/battle-performance";

export const pieceRules = {
  /** Time a frame may spend on waiting pieces, in ms. One is always made. */
  budgetMs: 3,
  /** Frames in a row that shells may put the waiting pieces off. */
  mostWait: 3,
};

export class PieceWork {
  /** Ids of the pieces waiting, in the order they were hit. */
  readonly waiting = new Set<string>();
  /** Frames in a row a shell landed while pieces waited. */
  putOff = 0;
}

/** Whether a changed piece may be drawn a few frames late. What is gone goes at once, and trees fall at once. */
export function canWait(object: Destructible) {
  const { kind, architecture } = object.original;
  return object.stage < 2 && (!!architecture || !!object.lining || kind === "rubble");
}

/** Draws waiting pieces while the frame's time for them lasts. `impact`: a shell landed in this frame, which has enough to do. */
export function drawWaitingPieces(self: Renderer, impact: boolean, budgetMs = pieceRules.budgetMs, now = () => performance.now()) {
  const work = self.pieceWork;
  if (!work.waiting.size) return 0;
  if (impact && ++work.putOff <= pieceRules.mostWait) return 0;
  work.putOff = 0;
  const start = now(),
    timed = battlePerformance.begin(),
    { objects, failing } = self.map.destruction ?? {};
  let made = 0;
  for (const id of work.waiting) {
    if (made && now() - start >= budgetMs) break;
    // Falling, or about to: the collapse view has what is drawn of it now.
    if (failing?.[id] !== undefined || self.kitCollapseView?.holds(id)) continue;
    work.waiting.delete(id);
    const object = objects?.[id];
    if (!object || !self.buildDestructible(object)) continue;
    self.queueWorldBatch(self.worldBatch(self.coverBatch, object.original.x, object.original.z));
    made++;
  }
  battlePerformance.end("pieceWork", timed);
  return made;
}
