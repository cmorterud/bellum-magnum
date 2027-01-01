import * as pc from "playcanvas";
import { expect, test, vi } from "vitest";
import { installBatchMemory } from "./batch-memory";
import { BufferPages, installBufferPages, isShared } from "./buffer-pages";
import { installCascadeMerge } from "./cascade-merge";
import { installKeptBatches } from "./kept-batches";
import { installShadowProxies } from "./shadow-proxies";
import { StillCasters } from "./still-casters";
import { colouredCopy } from "./tint-folding";
import { cameraOver, multiDrawDevice, stretchesOf } from "./still-casters.fixture";

const everywhere = 0b1111,
  near = 0b0011;

// A cell of scenery: boxes in two plain materials and one whose shadow needs
// its own shader, as swaying plants have. What it draws is read from what the
// graphics card was sent, not from the page's copy.
function world(keep: boolean, share = false) {
  const device = multiDrawDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene),
    app = { graphicsDevice: device, scene } as unknown as pc.AppBase;
  installBatchMemory(batcher);
  const pages = share
    ? installBufferPages(device, batcher, new BufferPages(device, { most: 1000, later: 200, first: 200, joins: 4, spare: 1 / 16 }))
    : undefined;
  installShadowProxies(app, batcher, { minBatches: 2, budgetMs: 1000 }, new StillCasters(app, { vertices: 3000, indices: 6000 }));
  installCascadeMerge(device, batcher);
  const stats = keep ? installKeptBatches(batcher) : undefined;
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  const group = batcher.addGroup("scenery", false, 200)!.id,
    materials = [0, 1, 2].map(() => new pc.StandardMaterial());
  materials[2].alphaTest = 0.5;
  for (const m of materials) m.update();
  type Piece = pc.Entity & { render: { batchGroupId: number; meshInstances: pc.MeshInstance[]; removeFromLayers(): void } };
  const pieces = new Map<number, Piece>();
  const add = (id: number, material: number, mask: number) => {
    const node = new pc.Entity(`piece ${id}`) as Piece;
    root.addChild(node);
    node.setPosition(id * 2, 0, material * 3);
    const instance = new pc.MeshInstance(mesh, materials[material], node);
    instance.castShadow = true;
    instance.shadowCascadeMask = mask;
    Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
    pieces.set(id, node);
  };
  const remove = (id: number) => {
    batcher.remove("render", group, pieces.get(id)!);
    pieces.delete(id);
  };
  const triangles = (instances: pc.MeshInstance[]) =>
    instances
      .flatMap((mi) => {
        const at: number[] = [],
          { base, count } = mi.mesh!.primitive[0],
          // The shared caster draws what its camera sees (still-casters.ts).
          stretches = mi.isVisibleFunc ? stretchesOf(mi, cameraOver(1e6)) : [[base, count]],
          sent = card.get(mi.mesh!.indexBuffer[0]) ?? [];
        mi.mesh!.getPositions(at);
        const corners = stretches.flatMap(([from, n]) => sent.slice(from, from + n));
        return Array.from({ length: corners.length / 3 }, (_, t) =>
          [0, 1, 2]
            .map((c) => corners[t * 3 + c])
            .map((i) =>
              at
                .slice(i * 3, i * 3 + 3)
                .map((v) => v.toFixed(3))
                .join(),
            )
            .join(" "),
        );
      })
      .sort();
  const shadowCasters = () => (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters.filter((m) => m.castShadow);
  return {
    batcher,
    group,
    stats,
    pages,
    pieces,
    materials,
    add,
    remove,
    drawn: () => triangles(layer.meshInstances),
    cast: (cascade: number) => triangles(shadowCasters().filter((m) => m.shadowCascadeMask & (1 << cascade))),
    batches: () => (batcher as unknown as { getBatches(id: number): pc.Batch[] }).getBatches(group),
  };
}
// Each index buffer as last sent.
const card = new Map<pc.IndexBuffer, number[]>(),
  unlock = pc.IndexBuffer.prototype.unlock;
pc.IndexBuffer.prototype.unlock = function (from = 0, length) {
  const storage = this.lock() as ArrayBuffer | Uint16Array,
    list = this.getFormat() === pc.INDEXFORMAT_UINT32 ? Uint32Array : Uint16Array,
    page = ArrayBuffer.isView(storage) ? storage : new list(storage),
    sent = card.get(this) ?? [],
    first = from / list.BYTES_PER_ELEMENT,
    end = length === undefined ? page.length : first + length / list.BYTES_PER_ELEMENT;
  for (let i = first; i < end; i++) sent[i] = page[i];
  card.set(this, sent);
  return unlock.call(this, from, length);
};

test.each([false, true])(
  "a cell with kept batches draws and casts exactly what one made again would, whatever changes (shared buffers: %s)",
  (share) => {
    const kept = world(true, share),
      again = world(false),
      both = [kept, again];
    let seed = 7,
      next = 0;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const addOne = () => {
      const id = next++,
        material = random(3),
        mask = random(2) ? everywhere : near;
      for (const w of both) w.add(id, material, mask);
    };
    for (let i = 0; i < 40; i++) addOne();
    for (const w of both) w.batcher.generate([w.group]);
    for (const _ of kept.pages?.gather() ?? []);
    for (let step = 0; step < 60; step++) {
      const ids = [...kept.pieces.keys()],
        id = ids[random(ids.length)],
        what = random(6);
      if (what < 3 && ids.length > 1) for (const w of both) w.remove(id);
      else if (what === 3) addOne();
      else if (what === 4) for (const w of both) w.pieces.get(id)!.translate(0, 1, 0);
      else for (const w of both) w.pieces.get(id)!.render.meshInstances[0].material = w.materials[(step + 1) % 3];
      for (const w of both) {
        w.batcher.generate([w.group]);
        w.batcher.updateAll();
      }
      expect(kept.drawn(), `step ${step}`).toEqual(again.drawn());
      for (let cascade = 0; cascade < 4; cascade++) expect(kept.cast(cascade), `step ${step}`).toEqual(again.cast(cascade));
      expect(kept.batches().every((b) => b.meshInstance)).toBe(true);
    }
    if (share) {
      expect(kept.batches().every((b) => isShared(b.meshInstance!.mesh!.vertexBuffer))).toBe(true);
      // Buffers that emptied are gone, but for one kept for the next batch.
      expect(kept.pages!.pages.size).toBeLessThan(5);
    }
    expect(kept.stats!.trimmed).toBeGreaterThan(10);
    expect(kept.stats!.kept).toBeGreaterThan(50);
  },
);

test("only the batch that gained a part is made again, and thrown away batches leave the layer", () => {
  const w = world(true);
  for (let i = 0; i < 9; i++) w.add(i, i % 3, everywhere);
  w.batcher.generate([w.group]);
  const before = w.batches(),
    made = w.stats!.made;
  w.add(9, 0, everywhere);
  w.batcher.generate([w.group]);
  expect(w.stats!.made).toBe(made + 1);
  expect(w.batches().filter((b) => before.includes(b))).toHaveLength(2);
  expect(w.drawn()).toHaveLength(10 * 12);
  for (const id of [...w.pieces.keys()]) w.remove(id);
  w.batcher.generate([w.group]);
  expect(w.batches()).toEqual([]);
  expect(w.drawn()).toEqual([]);
});

test("a part gained by a big batch gets a small one, which takes in the small ones before it", () => {
  const w = world(true);
  for (let i = 0; i < 60; i++) w.add(i, 0, everywhere);
  w.batcher.generate([w.group]);
  const [big] = w.batches(),
    sizes = () => w.batches().map((b) => b.origMeshInstances.length);
  // One new part, then one more each time: 60 stay put, the rest are batched again.
  for (let i = 60; i < 64; i++) {
    w.add(i, 0, everywhere);
    w.batcher.generate([w.group]);
    expect(w.batches()[0]).toBe(big);
    expect(sizes()).toEqual([60, i - 59]);
    expect(w.drawn()).toHaveLength((i + 1) * 12);
    expect(w.cast(0)).toHaveLength((i + 1) * 12);
  }
  w.remove(3);
  w.remove(61);
  w.batcher.generate([w.group]);
  expect(sizes()).toEqual([59, 3]);
  expect(w.drawn()).toHaveLength(62 * 12);
  // So many new ones that the big batch is worth making again.
  for (let i = 64; i < 84; i++) w.add(i, 0, everywhere);
  w.batcher.generate([w.group]);
  expect(sizes()).toEqual([82]);
  expect(w.drawn()).toHaveLength(82 * 12);
});

test.each([false, true])("a part's new colours are written over its old ones in the batch it is in (shared buffers: %s)", (share) => {
  const w = world(true, share),
    device = w.batcher.device,
    box = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    corners = box.vertexBuffer.numVertices,
    meshes: pc.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const mesh = colouredCopy(device, box, [i / 8, 0, 0], false)!;
    meshes.push(mesh);
    w.add(i, 0, everywhere);
    w.pieces.get(i)!.render.meshInstances[0].mesh = mesh;
  }
  w.batcher.generate([w.group]);
  for (const _ of w.pages?.gather() ?? []);
  // The parts that go leave their corners behind in the buffer.
  w.remove(1);
  w.batcher.generate([w.group]);
  const [batch] = w.batches(),
    made = w.stats!.made,
    mesh = batch.meshInstance!.mesh!;
  // The shade of every corner drawn, by the part it belongs to (they stand 2 m apart).
  const shades = () => {
    const at: number[] = [],
      colors: number[] = [],
      { base, count } = mesh.primitive[0],
      found = new Map<number, Set<number>>();
    mesh.getPositions(at);
    mesh.getColors(colors);
    for (const i of card.get(mesh.indexBuffer[0])!.slice(base, base + count)) {
      const part = Math.round(at[i * 3] / 2);
      found.set(part, (found.get(part) ?? new Set()).add(colors[i * 4]));
    }
    return [...found].sort(([a], [b]) => a - b).map(([part, shade]) => [part, ...shade]);
  };
  // In a shared buffer a colour is a byte a number.
  const shown = (shade: number) => (share ? Math.round(shade * 255) : shade);
  expect(shades()).toEqual([0, 2, 3, 4, 5].map((i) => [i, shown(i / 8)]));
  const part = w.pieces.get(3)!.render.meshInstances[0],
    sent = vi.spyOn(mesh.vertexBuffer, "unlock");
  const own = meshes[3].vertexBuffer,
    { offset } = [...own.format.elements].find((e) => e.name === pc.SEMANTIC_COLOR)!;
  new Float32Array(own.lock() as ArrayBuffer, offset, corners * 4).fill(0.9375);
  expect(w.stats!.repaint(part)).toBe(true);
  expect(shades()).toEqual([0, 2, 3, 4, 5].map((i) => [i, shown(i === 3 ? 0.9375 : i / 8)]));
  expect(sent.mock.calls.map(([, bytes]) => bytes)).toEqual([corners * (share ? 4 : 16)]);
  // It is still the same part to the next rebuild.
  w.batcher.generate([w.group]);
  expect(w.stats!.made).toBe(made);
  // A part that left, or that is in no batch yet, has none to repaint.
  w.remove(3);
  w.batcher.generate([w.group]);
  expect(w.stats!.repaint(part)).toBe(false);
});
