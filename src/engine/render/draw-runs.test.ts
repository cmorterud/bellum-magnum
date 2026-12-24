import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { cornersOf, installBufferPages } from "./buffer-pages";
import { installDrawRuns } from "./draw-runs";
import { multiDrawDevice } from "./still-casters.fixture";

type Drawn = { stretches: [number, number][]; material: pc.Material; buffer: pc.VertexBuffer };
type Commands = { count: number; impl: { glCounts: Int32Array; glOffsetsBytes: Int32Array } };

// Crates in cells of their own, so each cell and material is a batch, and a
// renderer that writes down what it is told to draw.
function world() {
  const device = multiDrawDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene),
    pages = installBufferPages(device, batcher),
    drawn: Drawn[] = [],
    camera = { id: 1 } as unknown as pc.Camera;
  const note = (mi: pc.MeshInstance) => {
    const commands = (mi as unknown as { getDrawCommands(c: pc.Camera): Commands | undefined }).getDrawCommands(camera),
      { base, count } = mi.mesh!.primitive[0];
    drawn.push({
      material: mi.material!,
      buffer: mi.mesh!.vertexBuffer,
      stretches: commands
        ? Array.from({ length: commands.count }, (_, i) => [commands.impl.glOffsetsBytes[i], commands.impl.glCounts[i]])
        : [[base, count]],
    });
  };
  const renderer = {
    renderForwardInternal: (_: unknown, calls: { drawCalls: pc.MeshInstance[] }) => calls.drawCalls.forEach(note),
    shadowRenderer: { submitCasters: (casters: pc.MeshInstance[]) => casters.forEach(note) },
  };
  installDrawRuns({ graphicsDevice: device, renderer } as unknown as pc.AppBase);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  const materials = [0, 1, 2].map(() => new pc.StandardMaterial());
  materials[2].blendType = pc.BLEND_NORMAL;
  for (const m of materials) m.update();
  const cell = (material: number, group = batcher.addGroup("cell", false, 200)!.id) => {
    const node = new pc.Entity("crate");
    root.addChild(node);
    const meshInstances = [new pc.MeshInstance(mesh, materials[material], node)];
    Object.assign(node, { render: { batchGroupId: group, meshInstances, removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
    batcher.generate([group]);
    return { group, batch: () => (batcher as unknown as { getBatches(id: number): pc.Batch[] }).getBatches(group)[0] };
  };
  const forward = (list: pc.MeshInstance[]) => {
    drawn.length = 0;
    const isNewMaterial = list.map((mi, i) => mi.material !== list[i - 1]?.material);
    (renderer.renderForwardInternal as unknown as (...a: unknown[]) => void)(
      camera,
      { drawCalls: list, isNewMaterial, shaderInstances: list },
      0,
      undefined,
      false,
    );
    return [...drawn];
  };
  const shadows = (list: pc.MeshInstance[]) => {
    drawn.length = 0;
    (renderer.shadowRenderer.submitCasters as unknown as (...a: unknown[]) => void)(list, null, camera);
    return [...drawn];
  };
  return { batcher, pages, cell, forward, shadows, materials };
}
const stretch = (mi: pc.MeshInstance) => [mi.mesh!.primitive[0].base, mi.mesh!.primitive[0].count];

test("batches of one material share a buffer and go out as one draw of each one's triangles", () => {
  const w = world(),
    // In the order they were built, not of their materials.
    cells = [0, 1, 0, 1, 0].map((m) => w.cell(m));
  for (const _ of w.pages.gather());
  const [a, x, b, y, c] = cells.map((s) => s.batch().meshInstance!);
  expect(new Set([a, x, b, y, c].map((m) => m.mesh!.vertexBuffer)).size).toBe(1);
  // Side by side by material.
  expect([a, b, c, x, y].map((m) => stretch(m)[0])).toEqual([0, 36, 72, 108, 144]);
  expect(cornersOf(b.mesh!)).toEqual({ from: 24, size: 24 });
  for (const draw of [w.forward, w.shadows]) {
    const drawn = draw([a, b, c, x, y]);
    expect(drawn.map((d) => d.material)).toEqual([w.materials[0], w.materials[1]]);
    expect(drawn.map((d) => d.stretches)).toEqual([[a, b, c].map(stretch), [x, y].map(stretch)]);
    // Only what the camera kept.
    expect(draw([a, c, y]).map((d) => d.stretches)).toEqual([[a, c].map(stretch), [stretch(y)]]);
  }
});

test("see-through batches, and any with something of its own to say, are drawn alone and in order", () => {
  const w = world(),
    cells = [2, 2, 0, 0, 0].map((m) => w.cell(m));
  for (const _ of w.pages.gather());
  const [g, h, a, b, c] = cells.map((s) => s.batch().meshInstance!);
  b.setParameter("tint", 1);
  expect(w.forward([a, b, c, h, g]).map((d) => d.stretches)).toEqual([[stretch(a), stretch(c)], [stretch(b)], [stretch(h)], [stretch(g)]]);
});

test("a batch made again in battle takes the room there is, and one emptied is kept for the next", () => {
  const w = world(),
    cells = [0, 0, 0].map((m) => w.cell(m));
  for (const _ of w.pages.gather());
  const buffer = cells[0].batch().meshInstance!.mesh!.vertexBuffer;
  w.batcher.generate([cells[1].group]);
  expect(cells[1].batch().meshInstance!.mesh!.vertexBuffer).toBe(buffer);
  // Packed tight, so one that gained a crate has to go elsewhere.
  w.cell(0, cells[1].group);
  expect(cells[1].batch().meshInstance!.mesh!.vertexBuffer).not.toBe(buffer);
  expect(w.pages.pages.size).toBe(2);
  for (const c of cells) w.batcher.removeGroup(c.group);
  expect(w.pages.pages.size).toBe(1);
  const later = w.cell(0),
    kept = later.batch().meshInstance!.mesh!.vertexBuffer;
  expect(kept).not.toBe(buffer);
  expect(w.pages.pages.size).toBe(1);
  w.batcher.removeGroup(later.group);
  expect(w.cell(0).batch().meshInstance!.mesh!.vertexBuffer).toBe(kept);
  // The next map waits for its own gathering.
  w.pages.wait();
  const next = w.cell(0).batch().meshInstance!.mesh!;
  expect(w.pages.pages.size).toBe(1);
  expect(next.vertexBuffer).not.toBe(kept);
  expect(next.primitive[0].base).toBe(0);
});
