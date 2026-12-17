import { expect, test } from "vitest";
import * as pc from "playcanvas";
import { Renderer } from "./rendering";

// A swaying material reads wind_sway from every mesh it draws. The village's
// crown and scrub spheres once lost the stream (Mesh.fromGeometry ignored a
// stream added after it) and logged a missing-attribute error in debug builds.
test("every sway primitive carries the wind stream, also once statically batched", () => {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(new pc.Layer({ id: pc.LAYERID_WORLD }));
  const r = Object.create(Renderer.prototype) as Renderer;
  Object.assign(r, { app: { graphicsDevice: device }, kitMeshes: new Map(), materials: new Map(), map: { id: "village" } });
  const batcher = new pc.BatchManager(device, root, scene),
    group = batcher.addGroup("plants", false, 100).id;
  for (const type of ["sphere", "cone", "box"] as const) {
    const mesh = (r as unknown as { windPrimitive: (t: string, b: number, f: number) => pc.Mesh }).windPrimitive(type, 0.5, 1);
    expect(mesh.vertexBuffer!.format.elements.map((e) => e.name)).toContain(pc.SEMANTIC_ATTR12);
    const node = new pc.Entity(type);
    root.addChild(node);
    Object.assign(node, {
      render: {
        batchGroupId: group,
        meshInstances: [new pc.MeshInstance(mesh, new pc.StandardMaterial(), node)],
        removeFromLayers: () => {},
      },
    });
    batcher.insert("render", group, node);
  }
  batcher.generate([group]);
  const batches = (batcher as unknown as { getBatches: (id: number) => { meshInstance: pc.MeshInstance }[] }).getBatches(group);
  expect(batches.length).toBeGreaterThan(0);
  for (const batch of batches)
    expect(batch.meshInstance.mesh!.vertexBuffer!.format.elements.map((e) => e.name)).toContain(pc.SEMANTIC_ATTR12);
});
