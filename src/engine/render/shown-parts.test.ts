import * as pc from "playcanvas";
import { expect, test, vi } from "vitest";
import { installShownParts, shownPartsRules, type Sight } from "./shown-parts";

// Soldiers are entities under the scene's root, each with parts on a joint.
function field(owners: number, parts = 2, segments = 1, sight?: Sight) {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(new pc.Layer({ id: pc.LAYERID_WORLD }));
  const batcher = new pc.BatchManager(device, root, scene),
    group = batcher.addGroup("soldiers", true, 500)!.id,
    other = batcher.addGroup("scenery", false, 500)!.id;
  installShownParts({ batcher, root } as unknown as pc.AppBase, [group], sight);
  const mesh = pc.Mesh.fromGeometry(
    device,
    new pc.BoxGeometry({ widthSegments: segments, lengthSegments: segments, heightSegments: segments }),
  );
  mesh.incRefCount();
  const material = new pc.StandardMaterial();
  const make = (id: number, groupId = group) => {
    const soldier = new pc.Entity(`soldier-${id}`),
      joint = new pc.Entity("joint");
    root.addChild(soldier);
    soldier.addChild(joint);
    soldier.setPosition(id * 3, 0, 0);
    return Array.from({ length: parts }, () => {
      const node = new pc.Entity("part");
      joint.addChild(node);
      const instance = new pc.MeshInstance(mesh, material, node);
      Object.assign(node, { render: { batchGroupId: groupId, meshInstances: [instance], removeFromLayers: () => {} } });
      batcher.insert("render", groupId, node);
      return { soldier, node, instance };
    });
  };
  // Parts of different soldiers alternate in the batch, as they may in the game.
  const made = Array.from({ length: owners }, (_, i) => make(i)),
    soldiers = made.map((m) => m[0].soldier);
  const batches = () =>
    (batcher as unknown as { _batchList: { batchGroupId: number; meshInstance: pc.MeshInstance; origMeshInstances: pc.MeshInstance[] }[] })
      ._batchList;
  const each = mesh.primitive[0].count;
  // The triangles drawn, by the soldier each belongs to; every one must be whole and his.
  const drawn = (batch = batches()[0]) => {
    const m = batch.meshInstance.mesh!,
      index: number[] = [],
      bones: number[] = [];
    (m.indexBuffer[0] as pc.IndexBuffer & { readData(out: number[]): number }).readData(index);
    m.getVertexStream(pc.SEMANTIC_BLENDINDICES, bones);
    const count: Record<string, number> = {};
    for (const i of index.slice(0, m.primitive[0].count)) {
      const part = batch.origMeshInstances[bones[i]];
      let node = part.node as pc.GraphNode;
      while (node.parent !== root) node = node.parent!;
      count[node.name] = (count[node.name] ?? 0) + 1;
    }
    return Object.fromEntries(Object.entries(count).map(([k, n]) => [k, n / each / parts]));
  };
  return { batcher, batches, soldiers, drawn, make, each, parts, other, group };
}
const hide = (e: pc.Entity) => e.setLocalScale(0, 0, 0),
  show = (e: pc.Entity) => e.setLocalScale(1, 1, 1);

test("a batch draws every shown soldier once and no hidden one", () => {
  const f = field(8);
  for (const i of [1, 2, 5, 6, 7]) hide(f.soldiers[i]);
  f.batcher.updateAll();
  expect(f.drawn()).toEqual({ "soldier-0": 1, "soldier-3": 1, "soldier-4": 1 });
  // One more than there is room for beside them, then several.
  show(f.soldiers[6]);
  f.batcher.updateAll();
  expect(f.drawn()).toEqual({ "soldier-0": 1, "soldier-3": 1, "soldier-4": 1, "soldier-6": 1 });
  for (const s of f.soldiers) show(s);
  f.batcher.updateAll();
  expect(Object.keys(f.drawn())).toHaveLength(8);
});

test("a soldier who appears is drawn in that very frame, however they come and go", () => {
  const f = field(12, 3);
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let frame = 0; frame < 400; frame++) {
    for (const s of f.soldiers) if (random() < 0.08) (s.getLocalScale().x ? hide : show)(s);
    f.batcher.updateAll();
    const drawn = f.drawn(),
      shown = f.soldiers.filter((s) => s.getLocalScale().x).map((s) => s.name);
    for (const name of shown) expect(drawn[name]).toBe(1);
    // Those gone may stay a while, never twice and never more than the rule allows.
    const gone = Object.keys(drawn).filter((n) => !shown.includes(n));
    for (const name of gone) expect(drawn[name]).toBe(1);
    expect(gone.length).toBeLessThanOrEqual(shownPartsRules.stale * Object.keys(drawn).length);
  }
});

test("nobody shown draws nothing, from a buffer the device was given, and it recovers", () => {
  const f = field(3);
  for (const s of f.soldiers) hide(s);
  const sent = vi.spyOn(pc.IndexBuffer.prototype, "unlock");
  f.batcher.updateAll();
  expect(sent.mock.contexts).toContain(f.batches()[0].meshInstance.mesh!.indexBuffer[0]);
  sent.mockRestore();
  expect(f.batches()[0].meshInstance.mesh!.primitive[0].count).toBe(0);
  const everywhere = { frustum: { containsAabb: () => true } } as unknown as pc.Camera,
    seen = () => (f.batches()[0].meshInstance as unknown as { _isVisible(c: pc.Camera): boolean })._isVisible(everywhere);
  expect(seen()).toBe(false);
  show(f.soldiers[2]);
  f.batcher.updateAll();
  expect(f.drawn()).toEqual({ "soldier-2": 1 });
  expect(seen()).toBe(true);
});

test("long lists with 32-bit numbers work the same, and other groups are left alone", () => {
  const f = field(6, 2, 40);
  f.make(20, f.other);
  for (const i of [0, 3]) hide(f.soldiers[i]);
  f.batcher.updateAll();
  const [soldiers, scenery] = [f.group, f.other].map((g) => f.batches().find((b) => b.batchGroupId === g)!);
  expect((soldiers.meshInstance.mesh!.indexBuffer[0] as pc.IndexBuffer).getFormat()).toBe(pc.INDEXFORMAT_UINT32);
  expect(Object.keys(f.drawn(soldiers))).toHaveLength(4);
  expect(scenery.meshInstance.mesh!.primitive[0].count).toBe(f.each * f.parts);
});

test("owners out of sight are left out, unless the batch casts their shadows itself", () => {
  let ahead = (owner: pc.GraphNode) => owner.name < "soldier-3";
  const f = field(8, 2, 1, () => (owner) => ahead(owner)),
    [batch] = (f.batcher.updateAll(), f.batches());
  batch.meshInstance.castShadow = true;
  f.batcher.updateAll();
  expect(Object.keys(f.drawn())).toHaveLength(8);
  batch.meshInstance.castShadow = false;
  f.batcher.updateAll();
  expect(f.drawn()).toEqual({ "soldier-0": 1, "soldier-1": 1, "soldier-2": 1 });
  // The player turns round: those now ahead are drawn in that frame.
  ahead = (owner) => owner.name >= "soldier-3";
  hide(f.soldiers[5]);
  f.batcher.updateAll();
  for (const i of [3, 4, 6, 7]) expect(f.drawn()[`soldier-${i}`]).toBe(1);
  expect(f.drawn()["soldier-5"]).toBeUndefined();
});
