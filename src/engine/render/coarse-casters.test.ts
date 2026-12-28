import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { type BufferPages, installBufferPages } from "./buffer-pages";
import { installCascadeMerge } from "./cascade-merge";
import { castAlike, castCoarsely, installCoarseCasters } from "./coarse-casters";
import { installDrawRuns } from "./draw-runs";
import { installKeptBatches } from "./kept-batches";
import { multiDrawDevice } from "./still-casters.fixture";

const everywhere = 0b1111,
  near = 0b0011;
type Commands = { count: number; impl: { glCounts: Int32Array; glOffsetsBytes: Int32Array } };

// Boxes that cast as the first of their triangles only.
function world() {
  const device = multiDrawDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene),
    pages = installBufferPages(device, batcher),
    sent: { mi: pc.MeshInstance; stretches: number[][] }[] = [],
    camera = { id: 1 } as unknown as pc.Camera,
    renderer = {
      renderForwardInternal: () => {},
      shadowRenderer: {
        submitCasters: (casters: pc.MeshInstance[]) => {
          for (const mi of casters) {
            const commands = (mi as unknown as { getDrawCommands(c: pc.Camera): Commands | undefined }).getDrawCommands(camera),
              { base, count } = mi.mesh!.primitive[0];
            sent.push({
              mi,
              stretches: commands
                ? Array.from({ length: commands.count }, (_, i) => [commands.impl.glOffsetsBytes[i], commands.impl.glCounts[i]])
                : [[base, count]],
            });
          }
        },
      },
    };
  installDrawRuns({ graphicsDevice: device, renderer } as unknown as pc.AppBase);
  installCoarseCasters(device, batcher);
  installCascadeMerge(device, batcher);
  installKeptBatches(batcher);
  const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    full = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
  mesh.incRefCount();
  full.incRefCount();
  castCoarsely(mesh, [0, 1, 2]);
  // A see-through material stands for any whose shadow needs its own shader.
  const bark = new pc.StandardMaterial();
  bark.alphaTest = 0.5;
  bark.update();
  const cell = () => batcher.addGroup("cell", false, 200)!.id,
    place = (group: number, x: number, mask: number, own = mesh) => {
      const node = new pc.Entity("part");
      root.addChild(node);
      node.setPosition(x, 0, 3);
      const instance = new pc.MeshInstance(own, bark, node);
      instance.castShadow = true;
      instance.shadowCascadeMask = mask;
      Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
      batcher.insert("render", group, node);
      return instance;
    };
  const casters = () => (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters;
  // The middles of the boxes each triangle cast into a cascade belongs to, and in how many draws.
  const cast = (cascade: number) => {
    sent.length = 0;
    (renderer.shadowRenderer.submitCasters as unknown as (...a: unknown[]) => void)(
      casters().filter((m) => m.castShadow && m.shadowCascadeMask & (1 << cascade)),
      null,
      camera,
    );
    const at: number[] = [];
    for (const { mi, stretches } of sent) {
      const { vertexBuffer, indexBuffer } = mi.mesh!,
        element = vertexBuffer.format.elements.find((e) => e.name === pc.SEMANTIC_POSITION)!,
        corners = new Float32Array(vertexBuffer.lock() as ArrayBuffer, element.offset),
        memory = indexBuffer[0]!.lock() as ArrayBuffer,
        list = indexBuffer[0]!.getFormat() === pc.INDEXFORMAT_UINT32 ? new Uint32Array(memory) : new Uint16Array(memory);
      for (const [from, count] of stretches)
        for (let i = from; i < from + count; i += 3) at.push(Math.round(corners[(list[i] * element.stride) / 4]));
    }
    return { at: at.sort((a, b) => a - b), draws: sent.length };
  };
  const gather = () => {
    for (const _ of pages.gather());
  };
  return { layer, batcher, pages: pages.pages as BufferPages, cell, place, cast, casters, gather, mesh, full, device };
}

test("a batch casts with the few triangles its meshes name, into the cascades of each part", () => {
  const w = world(),
    a = w.cell();
  w.place(a, 2, everywhere);
  w.place(a, 4, everywhere);
  w.place(a, 8, near);
  w.batcher.generate([a]);
  expect(w.layer.meshInstances).toHaveLength(1);
  expect(w.cast(0).at).toEqual([2, 4, 8]);
  expect(w.cast(3).at).toEqual([2, 4]);
});

test("batches in one buffer cast as one draw a cascade, when moved there and when made later", () => {
  const w = world(),
    cells = [10, 20, 30].map((x) => {
      const cell = w.cell();
      w.place(cell, x, everywhere);
      w.place(cell, x + 2, near);
      w.batcher.generate([cell]);
      return cell;
    });
  w.gather();
  expect(w.cast(3)).toEqual({ at: [10, 20, 30], draws: 1 });
  expect(w.cast(0)).toEqual({ at: [10, 12, 20, 22, 30, 32], draws: 1 });
  const later = [50, 60].map((x) => {
    const cell = w.cell();
    w.place(cell, x, everywhere);
    w.batcher.generate([cell]);
    return cell;
  });
  expect(w.cast(3)).toEqual({ at: [10, 20, 30, 50, 60], draws: 2 });
  for (const cell of [cells[1], later[0]]) w.batcher.removeGroup(cell);
  expect(w.cast(3)).toEqual({ at: [10, 30, 60], draws: 2 });
  for (const cell of [cells[0], cells[2], later[1]]) w.batcher.removeGroup(cell);
  expect(w.casters()).toHaveLength(0);
});

test("a part that goes takes its shadow with it, and the rest keep theirs", () => {
  const w = world(),
    a = w.cell();
  w.place(a, 2, everywhere);
  const felled = w.place(a, 4, everywhere);
  w.place(a, 6, everywhere);
  w.place(a, 8, near);
  w.batcher.generate([a]);
  w.gather();
  felled.visible = false;
  w.batcher.generate([a]);
  expect(w.cast(0).at).toEqual([2, 6, 8]);
  expect(w.cast(3).at).toEqual([2, 6]);
});

test("a batch with a mesh that names no triangles casts with all it has", () => {
  const w = world(),
    a = w.cell();
  w.place(a, 2, everywhere);
  w.place(a, 4, everywhere, w.full);
  w.batcher.generate([a]);
  expect(w.cast(0).at).toHaveLength(24);
  castAlike(w.mesh, w.full);
  const b = w.cell();
  w.place(b, 6, everywhere, w.full);
  w.batcher.generate([b]);
  expect(w.cast(0).at.filter((x) => x > 5)).toEqual([6]);
});
