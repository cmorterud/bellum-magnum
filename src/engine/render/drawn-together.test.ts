import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { drawTogether } from "./drawn-together";
import { multiDrawDevice } from "./still-casters.fixture";

test("a thing that goes takes its group along without a search through the whole scene", () => {
  const device = multiDrawDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(new pc.Layer({ id: pc.LAYERID_WORLD }));
  const batcher = new pc.BatchManager(device, root, scene),
    app = { graphicsDevice: device, scene, batcher, root } as unknown as pc.AppBase,
    gun = new pc.Entity("gun"),
    scenery = new pc.Entity("scenery");
  root.addChild(gun);
  root.addChild(scenery);
  const { _batchGroups: groups } = batcher as unknown as { _batchGroups: Record<string, unknown> },
    before = Object.keys(groups).length;
  drawTogether(app, gun, []);
  expect(Object.keys(groups)).toHaveLength(before + 1);

  let looked = 0;
  Object.defineProperty(scenery, "render", { get: () => void looked++ });
  gun.destroy();
  expect(Object.keys(groups)).toHaveLength(before);
  expect(looked).toBe(0);
  // The engine searches the scene again for everything else.
  expect((batcher as unknown as { rootNode: pc.GraphNode }).rootNode).toBe(root);
});
