import type * as pc from "playcanvas";

// Moves a part that a batch may draw to another joint. The engine answers a new
// parent by putting the part's meshes back in the scene's layers, although its
// batch goes on drawing them: every soldier's three wound patches were drawn
// again one by one (2026-12-22: some 100 of Verdun's 670 draws a frame, most of
// them scaled to nothing).
export function rehang(part: pc.Entity, parent: pc.Entity) {
  if (part.parent === parent) return;
  part.reparent(parent);
  if (part.render && part.render.batchGroupId >= 0) part.render.removeFromLayers();
}
