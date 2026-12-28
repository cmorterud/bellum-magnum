import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { fineFace } from "./fine-faces";
import { installShadowProxies, mergeableCaster } from "./shadow-proxies";
import { cameraOver, drawnBy, multiDrawDevice, stillCasters } from "./still-casters.fixture";

function world() {
  const device = multiDrawDevice(),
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
  const proxies = stillCasters(w.layer);
  expect(proxies).toHaveLength(1);
  expect(stats).toEqual({ groups: 1, proxies: 1 });
  const proxy = proxies[0];
  // Not drawn in the view: only a shadow caster.
  expect(w.layer.meshInstances.includes(proxy)).toBe(false);
  // World-space corners: the three boxes span x 0.5..5.5 at z 3.
  const { corners } = drawnBy(proxy, cameraOver(100)),
    xs = corners.map((c) => c[0]),
    zs = corners.map((c) => c[2]);
  expect(corners).toHaveLength(w.mesh.indexBuffer[0].numIndices * 3);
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
  const renewed = stillCasters(w.layer);
  expect(renewed).toHaveLength(1);
  expect(drawnBy(renewed[0], cameraOver(100)).corners).toHaveLength(corners.length);
  w.batcher.removeGroup(w.group);
  expect(stillCasters(w.layer)).toHaveLength(0);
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

test("faces marked too fine to matter are drawn but cast nothing", () => {
  const w = world();
  installShadowProxies(w.app, w.batcher, { minBatches: 2, budgetMs: 1000 });
  const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 0, 0, 6, 0, 0, 5, 1, 0],
    mesh = new pc.Mesh(w.device);
  mesh.setPositions(positions);
  mesh.setNormals(positions.map((_, i) => (i % 3 === 2 ? 1 : 0)));
  mesh.setColors([0, 1, 2, 3, 4, 5].flatMap((i) => [1, 1, 1, i < 3 ? 1 : fineFace]));
  mesh.setIndices([3, 4, 5, 0, 1, 2]);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  for (const material of [new pc.StandardMaterial(), new pc.StandardMaterial()]) w.place(0, material).instance.mesh = mesh;
  w.batcher.generate([w.group]);
  w.batcher.updateAll();
  const drawn = batches(w.batcher, w.group).map((b) => b.meshInstance);
  expect(drawn.map((m) => m.mesh!.primitive[0].count)).toEqual([6, 6]);
  const { corners } = drawnBy(stillCasters(w.layer)[0], cameraOver(100));
  expect(corners).toHaveLength(6);
  expect(Math.max(...corners.map((c) => c[0]))).toBeCloseTo(1);
});
