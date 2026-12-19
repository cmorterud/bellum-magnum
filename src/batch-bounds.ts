import type * as pc from "playcanvas";

// Soldier rigs and their weapons are drawn as dynamic batches: one draw for
// many moving parts. The engine re-measures every such batch's bounding box
// each frame from every part's world box, which on Spring Offensive was about
// 3% of the main thread (0.65 ms a frame, Dec 18 M3 profile). The box is only
// used to cull, so it is re-measured every `every` frames instead (batches
// take turns) and grown by `pad` metres to cover how far a part can move in
// between: a sprinting soldier crosses about 1.2 m in 6 frames at 30 FPS.
export const batchBoundsRules = { every: 6, pad: 4 };

interface DynamicBatch {
  dynamic: boolean;
  origMeshInstances: pc.MeshInstance[];
  meshInstance: { aabb: pc.BoundingBox; _aabbVer: number };
  _aabb: pc.BoundingBox;
}
interface Batcher {
  _dirtyGroups: number[];
  _batchList: (DynamicBatch | { dynamic: false })[];
  generate(groups: number[]): void;
  updateAll(): void;
}

export function installLazyBatchBounds(batcher: pc.BatchManager, rules = batchBoundsRules) {
  const internals = batcher as unknown as Batcher;
  const measured = new WeakMap<object, number>();
  let frame = 0;
  internals.updateAll = function updateAll() {
    if (this._dirtyGroups.length > 0) this.generate(this._dirtyGroups);
    frame++;
    const list = this._batchList;
    for (let i = 0; i < list.length; i++) {
      const batch = list[i] as DynamicBatch;
      if (!batch.dynamic) continue;
      // A new batch is measured at once; then in turn, one slot in `every`.
      const last = measured.get(batch);
      if (last !== undefined && (frame + i) % rules.every !== 0) continue;
      measured.set(batch, frame);
      const box = batch._aabb,
        parts = batch.origMeshInstances;
      box.copy(parts[0].aabb);
      for (let k = 1; k < parts.length; k++) box.add(parts[k].aabb);
      box.halfExtents.x += rules.pad;
      box.halfExtents.y += rules.pad;
      box.halfExtents.z += rules.pad;
      batch.meshInstance.aabb = box;
      batch.meshInstance._aabbVer = 0;
    }
  };
}
