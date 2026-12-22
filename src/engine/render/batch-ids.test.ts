import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { installBatchIds, skipFirstBatch } from "./batch-ids";

test("making every batch again leaves one of each, not the old ones beside the new", () => {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene);
  installBatchIds(batcher);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    material = new pc.StandardMaterial(),
    group = batcher.addGroup("scenery", false, 200)!.id;
  mesh.incRefCount();
  for (let x = 0; x < 3; x++) {
    const node = new pc.Entity("crate");
    root.addChild(node);
    node.setPosition(x * 2, 0, 0);
    const meshInstances = [new pc.MeshInstance(mesh, material, node)];
    Object.assign(node, { render: { batchGroupId: group, meshInstances, removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
  }
  batcher.generate([group]);
  expect(layer.meshInstances).toHaveLength(1);
  batcher.generate();
  expect(layer.meshInstances).toHaveLength(1);
  expect((batcher as unknown as { _batchList: unknown[] })._batchList).toHaveLength(1);
});

test("the engine still makes every batch before its first frame, unless told not to", () => {
  // The name this relies on; a new engine version may drop it.
  const made: string[] = [],
    app = Object.assign(new pc.EventHandler(), {
      _firstBatch: (pc.AppBase.prototype as unknown as { _firstBatch(): void })._firstBatch,
      batcher: { generate: () => made.push("all") },
    }) as unknown as pc.AppBase;
  const { _firstBatch } = app as unknown as { _firstBatch(): void };
  app.once("prerender", _firstBatch, app);
  skipFirstBatch(app);
  app.fire("prerender");
  expect(made).toEqual([]);
  app.once("prerender", _firstBatch, app);
  app.fire("prerender");
  expect(made).toEqual(["all"]);
});
