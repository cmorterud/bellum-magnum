import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { installBatchMemory } from "./batch-memory";
import { multiDrawDevice } from "./still-casters.fixture";

function twoBoxes(dynamic: boolean) {
  const device = multiDrawDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const batcher = new pc.BatchManager(device, root, scene),
    internals = batcher as unknown as {
      create(list: pc.MeshInstance[], dynamic: boolean, group: number): pc.Batch;
      collectBatchedMeshData(...a: unknown[]): { streams: Record<string, { buffer: Float32Array }> };
    },
    mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    material = new pc.StandardMaterial(),
    group = batcher.addGroup("boxes", dynamic, 200)!.id,
    gathered: { buffer: Float32Array }[] = [],
    { collectBatchedMeshData } = internals;
  internals.collectBatchedMeshData = function (...a) {
    const data = collectBatchedMeshData.apply(this, a);
    gathered.push(...Object.values(data.streams));
    return data;
  };
  installBatchMemory(batcher);
  const boxes = [0, 3].map((x) => {
    const node = new pc.Entity();
    root.addChild(node);
    node.setPosition(x, 0, 0);
    return new pc.MeshInstance(mesh, material, node);
  });
  return { batch: internals.create(boxes, dynamic, group), gathered, scene, mesh };
}

for (const dynamic of [false, true])
  it(`gives back what a ${dynamic ? "moving" : "still"} batch was gathered in, and its buffers when it goes`, () => {
    const { batch, gathered, scene, mesh } = twoBoxes(dynamic),
      made = batch.meshInstance!.mesh!,
      positions: number[] = [],
      list: number[] = [];
    expect(gathered.length).toBeGreaterThan(2);
    for (const { buffer } of gathered) expect(buffer.byteLength).toBe(0);
    // The batch itself is whole, read back from its buffers.
    expect(made.getPositions(positions)).toBe(48);
    expect(Math.max(...positions.filter((_, i) => i % 3 === 0))).toBeCloseTo(dynamic ? 0.5 : 3.5);
    expect(made.getIndices(list)).toBe(72);
    expect(Math.max(...list)).toBe(47);
    const copies = [made.vertexBuffer.lock() as ArrayBuffer, made.indexBuffer[0]!.lock() as ArrayBuffer];
    expect(copies.every((c) => c.byteLength > 0)).toBe(true);
    batch.destroy(scene, []);
    expect(copies.map((c) => c.byteLength)).toEqual([0, 0]);
    // The piece's own mesh is not the batch's.
    expect((mesh.vertexBuffer.lock() as ArrayBuffer).byteLength).toBeGreaterThan(0);
  });
