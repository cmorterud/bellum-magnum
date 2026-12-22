import type * as pc from "playcanvas";
import { battlePerformance } from "../battle-performance";

// Making a batch again copies every part in it. For the soldiers' batch that
// took 100 to 300 ms, so a profile says when it happens: `batchRebuild` in the
// CPU stages, and which kind of batch in the counts of a slow frame.
export function timeBatchRebuilds(batcher: pc.BatchManager, performance = battlePerformance) {
  const generate = batcher.generate;
  batcher.generate = function (groups?: number[]) {
    const start = performance.begin(),
      dynamic = start !== undefined && (groups?.some((id) => this.getGroupById(id)?.dynamic) ?? true);
    generate.call(this, groups);
    if (start === undefined) return;
    performance.end("batchRebuild", start);
    performance.count(dynamic ? "soldierBatchRebuilds" : "worldBatchRebuilds");
  };
}
