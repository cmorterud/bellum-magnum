import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { installCascadeMerge } from "./cascade-merge";

function world(merge = true) {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene);
  if (merge) installCascadeMerge(device, batcher);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  const group = batcher.addGroup("scenery", false, 200)!.id;
  // A see-through material stands for any whose shadow needs its own shader.
  const bark = new pc.StandardMaterial();
  bark.alphaTest = 0.5;
  bark.update();
  const place = (x: number, mask: number, material: pc.Material = bark) => {
    const node = new pc.Entity("part");
    root.addChild(node);
    node.setPosition(x, 0, 3);
    const instance = new pc.MeshInstance(mesh, material, node);
    instance.castShadow = true;
    instance.shadowCascadeMask = mask;
    Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
    return instance;
  };
  // The left edges of the boxes one cascade draws.
  const cast = (cascade: number) =>
    (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters
      .filter((m) => m.castShadow && m.shadowCascadeMask & (1 << cascade))
      .flatMap((m) => {
        const at: number[] = [],
          index: number[] = [],
          { base, count } = m.mesh!.primitive[0];
        m.mesh!.getPositions(at);
        (m.mesh!.indexBuffer[0] as pc.IndexBuffer & { readData(out: number[]): number }).readData(index);
        const xs = index.slice(base, base + count).map((i) => at[i * 3]),
          per = mesh.primitive[0].count;
        expect(m.aabb.getMin().x).toBeLessThanOrEqual(Math.min(...xs) + 1e-6);
        expect(m.aabb.getMax().x).toBeGreaterThanOrEqual(Math.max(...xs) - 1e-6);
        return Array.from({ length: count / per }, (_, k) => Math.min(...xs.slice(k * per, (k + 1) * per)));
      })
      .sort((a, b) => a - b);
  return { layer, batcher, group, place, cast, bark };
}
const everywhere = 0b1111,
  near = 0b0011;

test("parts that differ only in their cascades are drawn once, and every cascade keeps its triangles", () => {
  const apart = world(false),
    merged = world();
  for (const w of [apart, merged]) {
    w.place(9, near);
    w.place(1, everywhere);
    w.place(4, everywhere);
    w.place(6, near);
    w.batcher.generate([w.group]);
  }
  expect(apart.layer.meshInstances).toHaveLength(2);
  expect(merged.layer.meshInstances).toHaveLength(1);
  expect(merged.cast(0)).toEqual([0.5, 3.5, 5.5, 8.5]);
  expect(merged.cast(3)).toEqual([0.5, 3.5]);
  for (const cascade of [0, 1, 2, 3]) expect(merged.cast(cascade)).toEqual(apart.cast(cascade));
});

test("rebuilding or removing the group leaves no stray casters and keeps the buffers it still needs", () => {
  const w = world();
  w.place(1, everywhere);
  const limb = w.place(4, near);
  w.batcher.generate([w.group]);
  w.batcher.generate([w.group]);
  expect(w.cast(0)).toEqual([0.5, 3.5]);
  expect(w.cast(2)).toEqual([0.5]);
  limb.visible = false;
  w.batcher.generate([w.group]);
  expect(w.cast(0)).toEqual([0.5]);
  expect(w.cast(2)).toEqual([0.5]);
  w.batcher.removeGroup(w.group);
  expect(w.layer.meshInstances).toHaveLength(0);
  expect((w.layer as unknown as { shadowCasters: unknown[] }).shadowCasters).toHaveLength(0);
});

test("other materials, plain casters and cascades neither holds within the other stay apart", () => {
  const w = world(),
    other = w.bark.clone(),
    plain = new pc.StandardMaterial();
  w.place(1, everywhere);
  w.place(2, near, other);
  w.place(3, everywhere, plain);
  w.place(4, near, plain);
  w.batcher.generate([w.group]);
  expect(w.layer.meshInstances).toHaveLength(4);
  const v = world();
  v.place(1, 0b0110);
  v.place(2, near);
  v.batcher.generate([v.group]);
  expect(v.layer.meshInstances).toHaveLength(2);
});

test("parts that cast no shadow join whatever cascades they name, with no caster added", () => {
  const w = world();
  for (const instance of [w.place(1, everywhere), w.place(2, near)]) instance.castShadow = false;
  w.batcher.generate([w.group]);
  expect(w.layer.meshInstances).toHaveLength(1);
  expect(w.cast(0)).toEqual([]);
  expect(w.cast(3)).toEqual([]);
});
