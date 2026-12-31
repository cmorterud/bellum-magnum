// Draws crates, barrels, timber, logs, stumps and heaps of stone from their
// Blender models (src/scenery-props.ts), a trial behind `?blender`.
import * as pc from "playcanvas";
import type { Box } from "../map";
import type { Renderer } from "../rendering";
import { propsModel, sceneryProp, stoneHeap } from "../scenery-props";
import { trenchModel } from "../trench-walls";
import { propModel } from "./blender-props";
import { paleWood } from "./pale-materials";

/** Stands the model for this piece of scenery under `root`; false while there is none, or no model has come. */
export function drawSceneryModel(
  self: Renderer,
  root: pc.Entity,
  { id, stage }: { id: string; stage: number },
  b: Box,
  base: number,
  h: number,
  stone: () => pc.Material,
) {
  const props = propModel(propsModel),
    boards = propModel(trenchModel);
  if (!props || !boards) return false;
  // A cliff's own stone and the boulders of the hills are other things than a heap of broken wall.
  const heap = b.kind === "rubble" && !!self.map.noMansLand && !self.map.slides && self.map.moment?.fall.kind !== "slide",
    key = `${propsModel}-${id}-${stage}-${b.w}-${h}-${b.d}`,
    made = self.kitMeshes.has(key) ? undefined : heap ? stoneHeap(props, b, h, "#a2967f") : sceneryProp(props, boards, b, h, stage > 0);
  if (!made && !self.kitMeshes.has(key)) return false;
  const mesh = self.modelMesh(key, () => ({ ...made!, likeCube: !heap })),
    part = new pc.Entity(`${b.farmProp ?? b.kind} model`);
  part.addComponent("render", {
    meshInstances: [new pc.MeshInstance(mesh, heap ? stone() : paleWood(self), part)],
    castShadows: true,
    receiveShadows: true,
    batchGroupId: self.batchGroup,
  });
  part.setLocalPosition(b.x, base, b.z);
  root.addChild(part);
  return true;
}
