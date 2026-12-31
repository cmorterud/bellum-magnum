// The garrison's furniture and lanterns in Fort Vaux, from their Blender
// models (src/garrison-models.ts). None of it throws a shadow: the sun never
// comes under the fort's concrete, and its lamps throw none.
import * as pc from "playcanvas";
import { furniture, garrisonModel, lantern } from "../garrison-models";
import type { Box } from "../map";
import { joined } from "../painted-parts";
import type { Renderer } from "../rendering";
import { propModel } from "./blender-props";
import { paintedMesh } from "./painted-show";

export const garrisonParts = () => propModel(garrisonModel);

/** Stands a bunk, a table or the barricade under `root`; false for anything else, and when no model came. */
export function standFurniture(self: Renderer, root: pc.Entity, b: Box, base: number): boolean {
  const parts = garrisonParts(),
    key = `garrison:${b.id}`;
  if (!parts || b.architecture?.building !== "fort") return false;
  if (!self.kitMeshes?.has(key)) {
    const made = furniture(parts, b);
    if (!made) return false;
    paintedMesh(self, key, () => ({ data: joined(made.solid, made.fine), far: made.solid.indices.length }));
  }
  const e = new pc.Entity("garrison furniture");
  e.addComponent("render", {
    meshInstances: [new pc.MeshInstance(self.kitMeshes.get(key)!, self.paintedMaterial(), e)],
    castShadows: false,
    receiveShadows: true,
    batchGroupId: self.batchGroup,
  });
  e.setLocalPosition(b.x, base, b.z);
  root.addChild(e);
  return true;
}

/** The iron of a lantern on `hang`, which swings, and the shape of its glass; undefined when no model came. */
export function hangLantern(self: Renderer, hang: pc.Entity, over: number) {
  const parts = garrisonParts(),
    glass = parts?.get("glass");
  if (!parts || !glass) return undefined;
  const iron = paintedMesh(self, `garrison-lantern:${over.toFixed(3)}`, () => {
    const { solid, fine } = lantern(parts, over);
    return { data: joined(solid, fine) };
  });
  hang.addComponent("render", { meshInstances: [new pc.MeshInstance(iron, self.paintedMaterial(), hang)], castShadows: false });
  return self.modelMesh("garrison-lantern-glass", () => ({
    positions: glass.positions,
    normals: glass.normals,
    uvs: Array.from(glass.uvs),
    indices: glass.indices,
  }));
}
