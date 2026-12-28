// Puts ground that a worker shaped into the battlefield: what stands on it, and what is seen.
import { battlePerformance } from "../engine/battle-performance";
import type { GroundPatch } from "../ground-work";
import type { Renderer } from "../rendering";
import { giveBack } from "../engine/render/give-back";
import { TerrainBlocks } from "../engine/render/terrain-blocks";

export function collideTerrainPatch(self: Renderer, key: string, data: { positions: ArrayLike<number>; indices: ArrayLike<number> }) {
  // Reuse the entity and mesh. Native collision still changes synchronously.
  let patch = self.terrainPatches.get(key);
  if (!patch) {
    patch = { entity: self.joint(`terrain ${key}`, self.mapRoot) };
    self.terrainPatches.set(key, patch);
  }
  const physicsStart = battlePerformance.begin();
  if (!self.terrainPhysics.setPatch(key, data, patch.entity)) battlePerformance.count("terrainCollisionFull");
  battlePerformance.end("terrainCollision", physicsStart);
  battlePerformance.count("terrainPatches");
}

export function drawShapedGround(self: Renderer, patch: GroundPatch) {
  self.terrainPatches.get(patch.key)!.data = undefined;
  groundBlocks(self).set(patch.key, { ...patch, positions: patch.drawn }, true);
  // The collider took copies.
  giveBack(patch.positions);
  giveBack(patch.indices);
}
/** A patch of the untouched battlefield that a worker shaped while it was built (src/surface-bake.ts). */
export function placeShapedGround(self: Renderer, patch: GroundPatch) {
  if (!patch.indices.length) return;
  collideTerrainPatch(self, patch.key, patch);
  drawShapedGround(self, patch);
}

export function groundBlocks(self: Renderer) {
  return (self.terrainBlocks ??= new TerrainBlocks(
    self.app.graphicsDevice,
    (name) => self.joint(name, self.mapRoot),
    () => {
      const material = self.map.terrain ? self.surfaceMaterial("mud", "#ffffff") : self.material("#ffffff");
      material.diffuseVertexColor = true;
      material.update();
      return material;
    },
    self.stillCasters,
  ));
}
