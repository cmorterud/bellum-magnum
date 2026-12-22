import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../../../tools/model-scene";

// Meshes that a batch draws and that a layer draws again on their own.
function drawnTwice(app: pc.AppBase, batcher: pc.BatchManager) {
  const batched = (batcher as unknown as { _batchList: { origMeshInstances: pc.MeshInstance[] }[] })._batchList.flatMap(
    (b) => b.origMeshInstances,
  );
  const alone = new Set(app.scene.layers.layerList.flatMap((layer) => layer.meshInstances));
  return { batched: batched.length, twice: batched.filter((m) => alone.has(m)).map((m) => m.node.name) };
}

test("a soldier's wound patches stay out of the scene's layers when he is reused or wounded in the leg", () => {
  const { r, p, destroy } = modelScene("french"),
    batcher = new pc.BatchManager(r.app.graphicsDevice, r.app.root, r.app.scene);
  r.app._batcher = batcher;
  r.actorBatches = [batcher.addGroup("soldiers", true, 200)!.id];
  r.batchGroup = r.actorBatches[0];
  r.people[0].destroy();
  r.people = [];
  r.soldiers = [];
  r.createSoldier(p);
  batcher.generate();
  try {
    expect(drawnTwice(r.app, batcher).batched).toBeGreaterThan(10);
    expect(drawnTwice(r.app, batcher).twice).toEqual([]);
    // Into the battle from the briefing's warm-up.
    const [root] = r.people,
      [rig] = r.soldiers;
    p.woundMarks = [{ zone: "legs", side: -1, front: true }];
    r.showWounds(p, rig);
    expect(rig.woundPatches[0].part.parent).toBe(rig.legs[0].hip);
    expect(drawnTwice(r.app, batcher).twice).toEqual([]);
    r.people = [];
    r.soldiers = [];
    r.reuseSoldier(p, root, rig);
    expect(rig.woundPatches[0].part.parent).toBe(rig.upper);
    expect(drawnTwice(r.app, batcher).twice).toEqual([]);
  } finally {
    destroy();
  }
});
