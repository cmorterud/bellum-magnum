// Puts ground that a worker shaped into the battlefield: what stands on it, and what is seen.
import { battlePerformance } from "../engine/battle-performance";
import type { GroundPatch } from "../ground-work";
import type { Renderer } from "../rendering";
import { onUnlessOff } from "../visual-switches";
import { terrainPatchSize } from "../map";
import { giveBack } from "../engine/render/give-back";
import { plainLight } from "../engine/render/plain-light";
import { TerrainBlocks } from "../engine/render/terrain-blocks";

function patchAt(self: Renderer, key: string) {
  let patch = self.terrainPatches.get(key);
  if (!patch) {
    patch = { entity: self.joint(`terrain ${key}`, self.mapRoot) };
    self.terrainPatches.set(key, patch);
  }
  return patch;
}

export function collideTerrainPatch(
  self: Renderer,
  key: string,
  data: { positions: ArrayLike<number>; indices: ArrayLike<number>; heights?: Float32Array },
) {
  self.afterwards?.drop(`ground ${key}`);
  // Reuse the entity and mesh. Native collision still changes synchronously.
  const patch = patchAt(self, key);
  const physicsStart = battlePerformance.begin();
  if (data.heights) self.terrainPhysics.setHeights(key, data.heights, patch.entity);
  else if (!self.terrainPhysics.setPatch(key, data, patch.entity)) battlePerformance.count("terrainCollisionFull");
  battlePerformance.end("terrainCollision", physicsStart);
  battlePerformance.count("terrainPatches");
}

export function drawShapedGround(self: Renderer, patch: GroundPatch, collided = true) {
  // The corners drawn until now go: a collider still to be made of them is made first.
  self.afterwards?.finish(`ground ${patch.key}`);
  self.terrainPatches.get(patch.key)!.data = undefined;
  groundBlocks(self).set(patch.key, patch, true);
  // The collider took a copy, or takes it later.
  if (collided) giveBack(patch.indices);
}
/** A patch of the untouched battlefield that a worker shaped while it was built (src/surface-bake.ts). */
export function placeShapedGround(self: Renderer, patch: GroundPatch) {
  if (!patch.indices.length) return;
  if (!self.afterwards) {
    collideTerrainPatch(self, patch.key, patch);
    drawShapedGround(self, patch);
    return;
  }
  // Only the fallen, debris and the camera meet the collider: it can wait for the start button.
  patchAt(self, patch.key);
  drawShapedGround(self, patch, false);
  self.afterwards.set(
    `ground ${patch.key}`,
    (function* () {
      collideTerrainPatch(self, patch.key, patch);
      giveBack(patch.indices);
    })(),
  );
}
/** The ground at a place, made fit to fall on now if it still waits. */
export function groundToFallOn(self: Renderer, { x, z }: { x: number; z: number }) {
  if (!self.afterwards?.size) return;
  const at = (v: number) => Math.floor(v / terrainPatchSize);
  for (const dx of [-fallReach, fallReach])
    for (const dz of [-fallReach, fallReach]) self.afterwards.finish(`ground ${at(x + dx)},${at(z + dz)}`);
}
// Metres a falling man may cover.
const fallReach = 2;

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
    // `?farground=0` draws all of it at any distance, to compare.
    (plainLight.on || (self.map.playArea?.width ?? 0) > 300) && onUnlessOff("farground"),
  ));
}
