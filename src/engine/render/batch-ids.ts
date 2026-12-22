import type * as pc from "playcanvas";

// Asked to make every batch (no group ids), the engine takes the ids from its
// list of groups as strings, and looks for the old batches by number: it finds
// none. So the old batches stayed next to the new ones, and everything in them
// was drawn twice, in the view and in every shadow map. The engine asks for
// just that before its first frame, so all scenery was, until a blast made its
// cell again (PlayCanvas 2.23.3).

type Batcher = { _batchGroups: Record<string, unknown>; generate(groupIds?: number[]): void };

/** Install before anything else that wraps `generate`. */
export function installBatchIds(batcher: pc.BatchManager) {
  const internals = batcher as unknown as Batcher,
    { generate } = internals;
  internals.generate = function (groupIds) {
    generate.call(this, groupIds ?? Object.keys(this._batchGroups).map(Number));
  };
}

/** Leaves out the making of every batch before the first frame, for a game that has made them all by then. */
export function skipFirstBatch(app: pc.AppBase) {
  const { _firstBatch } = app as unknown as { _firstBatch(): void };
  app.off("prerender", _firstBatch, app);
}
