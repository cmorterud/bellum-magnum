// What shells leave to be drawn, spread over the frames after them instead of
// done in the frame each one lands.
import type { Renderer } from "../rendering";
import { battlePerformance } from "../engine/battle-performance";
import { drawWaitingPieces } from "./piece-work";

// One heavy job a frame. The frame a shell lands already carries the
// crater's simulation, so it does neither; after that, terrain rebuilds and
// visual work (mesh uploads, casualty setup) take turns.
export function catchUpWithShells(self: Renderer) {
  const impact = self.worldChanged;
  self.worldChanged = false;
  const terrainStart = battlePerformance.begin();
  const rebuilt = impact || (self.visualTurn && self.visualWork.size) ? 0 : self.flushTerrainWork();
  battlePerformance.end("terrainWork", terrainStart);
  const visualStart = battlePerformance.begin();
  const jobs = impact || rebuilt ? 0 : self.visualWork.flush();
  battlePerformance.count("visualJobs", jobs);
  battlePerformance.end("visualWork", visualStart);
  const blockStart = battlePerformance.begin();
  if (self.terrainBlocks?.step()) battlePerformance.end("terrainBlocks", blockStart);
  const pieces = drawWaitingPieces(self, impact);
  self.visualTurn = rebuilt > 0;
  self.relightWaited = impact || rebuilt || jobs || pieces || self.dirtyWorldBatches?.size ? self.relightWaited + 1 : 0;
  self.flushWorldBatches();
}
