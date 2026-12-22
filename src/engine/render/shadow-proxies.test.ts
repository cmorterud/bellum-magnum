import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { installShadowProxies, mergeableCaster } from "./shadow-proxies";

function world() {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  const group = batcher.addGroup("scenery", false, 200)!.id;
  const place = (x: number, material: pc.Material) => {
    const node = new pc.Entity("cover");
    root.addChild(node);
    node.setPosition(x, 0, 3);
    const instance = new pc.MeshInstance(mesh, material, node);
    instance.castShadow = true;
    Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
    return { node, instance };
  };
  const app = { graphicsDevice: device, scene } as unknown as pc.AppBase;
  return { device, root, scene, layer, batcher, mesh, group, place, app };
}
const casters = (layer: pc.Layer) => (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters;
const batches = (batcher: pc.BatchManager, id: number) =>
  (batcher as unknown as { getBatches(id: number): { meshInstance: pc.MeshInstance }[] }).getBatches(id);

test("a static group's opaque batches cast through one merged depth mesh, built once a frame", () => {
  const w = world();
  const stats = installShadowProxies(w.app, w.batcher, { minBatches: 2, budgetMs: 1000 });
  const red = new pc.StandardMaterial(),
    blue = new pc.StandardMaterial();
  w.place(1, red);
  w.place(2, red);
  w.place(5, blue);
  w.batcher.generate([w.group]);
  const drawn = batches(w.batcher, w.group).map((b) => b.meshInstance);
  expect(drawn).toHaveLength(2);
  // Until the frame's update, the batches still cast.
  expect(drawn.every((m) => m.castShadow)).toBe(true);
  w.batcher.updateAll();
  expect(drawn.every((m) => !m.castShadow)).toBe(true);
  const proxies = casters(w.layer).filter((m) => m.node?.name === "shadow proxy");
  expect(proxies).toHaveLength(1);
  expect(stats).toEqual({ groups: 1, proxies: 1 });
  const proxy = proxies[0];
  // Not drawn in the view: only a shadow caster.
  expect(w.layer.meshInstances.includes(proxy)).toBe(false);
  const box = w.mesh.indexBuffer[0].numIndices;
  expect(proxy.mesh!.primitive[0].count).toBe(box * 3);
  // World-space corners: the three boxes span x 0.5..5.5 at z 3.
  const p: number[] = [];
  proxy.mesh!.getPositions(p);
  const xs = p.filter((_, i) => i % 3 === 0),
    zs = p.filter((_, i) => i % 3 === 2);
  expect(Math.min(...xs)).toBeCloseTo(0.5);
  expect(Math.max(...xs)).toBeCloseTo(5.5);
  expect(Math.min(...zs)).toBeCloseTo(2.5);
  expect(proxy.aabb.getMax().x).toBeCloseTo(5.5);
  // Made again, the new batches cast until the next update, and so does the
  // last proxy: a batch kept from before (kept-batches.ts) has no other shadow.
  w.batcher.generate([w.group]);
  expect(casters(w.layer)).toContain(proxy);
  expect(batches(w.batcher, w.group).every((b) => b.meshInstance.castShadow)).toBe(true);
  w.batcher.updateAll();
  const renewed = casters(w.layer).filter((m) => m.node?.name === "shadow proxy");
  expect(renewed).toHaveLength(1);
  expect(renewed[0]).not.toBe(proxy);
  w.batcher.removeGroup(w.group);
  expect(casters(w.layer).filter((m) => m.node?.name === "shadow proxy")).toHaveLength(0);
});

test("alpha-tested, blended and vertex-chunk materials keep their own casters", () => {
  const w = world();
  const plain = new pc.StandardMaterial(),
    leaves = new pc.StandardMaterial(),
    glass = new pc.StandardMaterial(),
    sway = new pc.StandardMaterial();
  leaves.alphaTest = 0.5;
  glass.blendType = pc.BLEND_NORMAL;
  sway.getShaderChunks().set("transformCoreVS", "/* sway */");
  for (const m of [plain, leaves, glass, sway]) m.update();
  const instance = (m: pc.Material) => {
    const mi = new pc.MeshInstance(w.mesh, m, new pc.GraphNode());
    mi.castShadow = true;
    return mi;
  };
  expect(mergeableCaster(instance(plain))).toBe(true);
  expect(mergeableCaster(instance(leaves))).toBe(false);
  expect(mergeableCaster(instance(glass))).toBe(false);
  expect(mergeableCaster(instance(sway))).toBe(false);
  const off = instance(plain);
  off.castShadow = false;
  expect(mergeableCaster(off)).toBe(false);
});
