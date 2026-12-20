import { describe, expect, it } from "vitest";
import { BoundingBox, Vec3 } from "playcanvas";
import { installLazyBatchBounds } from "./batch-bounds";

function fakeBatcher() {
  const part = (x: number) => ({ aabb: new BoundingBox(new Vec3(x, 0, 0), new Vec3(1, 1, 1)) });
  const batch = {
    dynamic: true,
    origMeshInstances: [part(0), part(10)],
    meshInstance: { aabb: new BoundingBox(), _aabbVer: 5 },
    _aabb: new BoundingBox(),
  };
  const batcher = {
    _dirtyGroups: [] as number[],
    _batchList: [batch],
    generated: 0,
    generate() {
      this.generated++;
    },
    updateAll() {},
  };
  return { batcher, batch };
}

describe("lazy dynamic batch bounds", () => {
  it("measures a new batch at once, padded, then only in its turn", () => {
    const { batcher, batch } = fakeBatcher();
    installLazyBatchBounds(batcher as never, { every: 3, pad: 2 });
    batcher.updateAll();
    expect(batch.meshInstance.aabb.getMin().x).toBeCloseTo(-3);
    expect(batch.meshInstance.aabb.getMax().x).toBeCloseTo(13);
    expect(batch.meshInstance._aabbVer).toBe(0);
    batch.origMeshInstances[1].aabb.center.x = 50;
    let measured = 0;
    for (let f = 0; f < 3; f++) {
      batcher.updateAll();
      if (batch.meshInstance.aabb.getMax().x > 50) measured++;
    }
    expect(measured).toBeGreaterThan(0);
  });
  it("still generates dirty groups", () => {
    const { batcher } = fakeBatcher();
    installLazyBatchBounds(batcher as never);
    batcher._dirtyGroups.push(1);
    batcher.updateAll();
    expect(batcher.generated).toBe(1);
  });
});
