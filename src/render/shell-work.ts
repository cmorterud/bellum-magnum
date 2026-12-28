// What shells leave to be drawn, spread over the frames after them instead of
// done in the frame each one lands.
import type { Renderer } from "../rendering";
import { battlePerformance } from "../engine/battle-performance";
import { drawWaitingPieces, pieceRules } from "./piece-work";
import { SpareTime } from "./spare-time";

// One heavy job a frame. The frame a shell lands already carries the
// crater's simulation, so it does neither; after that, terrain rebuilds and
// visual work (mesh uploads, casualty setup) take turns. All of it shares the
// frame's spare time (spare-time.ts).
export function catchUpWithShells(self: Renderer) {
  const impact = self.worldChanged,
    // (Tests build a bare renderer without field initialisers.)
    spare = (self.spare ??= new SpareTime());
  spare.whole = !self.patientInBattle;
  spare.open();
  self.worldChanged = false;
  const terrainStart = battlePerformance.begin();
  const rebuilt =
    impact || (self.visualTurn && self.visualWork.size) ? 0 : (spare.give("ground", 4, (ms) => self.flushTerrainWork(ms)) ?? 0);
  battlePerformance.end("terrainWork", terrainStart);
  const visualStart = battlePerformance.begin();
  const jobs = impact || rebuilt || !self.visualWork.size ? 0 : (spare.give("visual", 4, (ms) => self.visualWork.flush(ms)) ?? 0);
  battlePerformance.count("visualJobs", jobs);
  battlePerformance.end("visualWork", visualStart);
  const blocks = self.terrainBlocks;
  if (blocks?.waiting) {
    const blockStart = battlePerformance.begin();
    if (spare.give("blocks", 4, () => blocks.step())) battlePerformance.end("terrainBlocks", blockStart);
  }
  const pieces = self.pieceWork?.waiting.size
    ? (spare.give("pieces", pieceRules.budgetMs, (ms) => drawWaitingPieces(self, impact, ms)) ?? 0)
    : 0;
  self.visualTurn = rebuilt > 0;
  self.relightWaited = impact || rebuilt || jobs || pieces || self.dirtyWorldBatches?.size ? self.relightWaited + 1 : 0;
  self.flushWorldBatches();
}
