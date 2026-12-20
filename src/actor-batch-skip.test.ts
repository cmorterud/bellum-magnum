import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { ActorBatchSkip } from "./actor-batch-skip";

test("a hidden soldier's run in a dynamic batch turns degenerate and comes back intact", () => {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(new pc.Layer({ id: pc.LAYERID_WORLD }));
  const batcher = new pc.BatchManager(device, root, scene);
  const group = batcher.addGroup("articulated soldiers", true, 200)!.id;
  const box = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  box.incRefCount();
  const material = new pc.StandardMaterial();
  const soldiers = [0, 1, 2].map((id) => {
    const soldier = new pc.Entity(`soldier-${id}`);
    root.addChild(soldier);
    soldier.setPosition(id * 3, 0, 0);
    for (const name of ["torso", "thigh"]) {
      const part = new pc.Entity(name);
      soldier.addChild(part);
      const instance = new pc.MeshInstance(box, material, part);
      Object.assign(part, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
      batcher.insert("render", group, part);
    }
    return soldier;
  });
  batcher.generate([group]);
  const list = (batcher as unknown as { _batchList: Parameters<ActorBatchSkip["update"]>[0] })._batchList;
  expect(list).toHaveLength(1);
  const mesh = list[0].meshInstance!.mesh!;
  const ib = mesh.indexBuffer[0];
  const original = new Uint16Array(ib.storage as ArrayBuffer).slice();
  const per = box.primitive[0].count * 2;
  const hidden = new Set<number>([1]);
  const skip = new ActorBatchSkip();
  const ownerOf = (node: pc.GraphNode) => soldiers.indexOf(node.parent as pc.Entity);
  skip.update(
    list,
    (g) => g === group,
    ownerOf,
    (id) => hidden.has(id),
  );
  const now = () => new Uint16Array(ib.storage as ArrayBuffer);
  expect(skip.stats).toMatchObject({ batches: 1, runs: 3, skipped: 1, writes: 1 });
  // Soldier 0 and 2 untouched; soldier 1 one repeated vertex of its own.
  expect([...now().subarray(0, per)]).toEqual([...original.subarray(0, per)]);
  expect([...now().subarray(per * 2)]).toEqual([...original.subarray(per * 2)]);
  const run = now().subarray(per, per * 2);
  expect(new Set(run).size).toBe(1);
  expect(run[0]).toBe(original[per]);
  // Nothing changed: no upload.
  skip.update(
    list,
    (g) => g === group,
    ownerOf,
    (id) => hidden.has(id),
  );
  expect(skip.stats.writes).toBe(1);
  hidden.clear();
  skip.update(
    list,
    (g) => g === group,
    ownerOf,
    (id) => hidden.has(id),
  );
  expect([...now()]).toEqual([...original]);
  expect(skip.stats).toMatchObject({ skipped: 0, writes: 2 });
  // A regenerated batch is a new mesh: picked up afresh.
  hidden.add(2);
  batcher.generate([group]);
  const fresh = (batcher as unknown as { _batchList: Parameters<ActorBatchSkip["update"]>[0] })._batchList;
  skip.update(
    fresh,
    (g) => g === group,
    ownerOf,
    (id) => hidden.has(id),
  );
  expect(skip.stats).toMatchObject({ batches: 1, skipped: 1 });
  const tail = new Uint16Array(fresh[0].meshInstance!.mesh!.indexBuffer[0].storage as ArrayBuffer).subarray(per * 2);
  expect(new Set(tail).size).toBe(1);
});
