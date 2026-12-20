import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { TintFolding, colouredCopy } from "./tint-folding";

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
    Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
    batcher.insert("render", group, node);
    return instance;
  };
  return { device, batcher, mesh, group, place };
}
const batches = (batcher: pc.BatchManager, id: number) =>
  (batcher as unknown as { getBatches(id: number): { meshInstance: pc.MeshInstance }[] }).getBatches(id);
const flat = (hex: string) => {
  const m = new pc.StandardMaterial();
  m.diffuse = new pc.Color().fromString(hex);
  m.update();
  return m;
};

test("colours of one family share one batch; a lone family and unregistered materials keep theirs", () => {
  const w = world(),
    folding = new TintFolding(w.device);
  folding.install(w.batcher as never);
  const make = () => flat("#ffffff");
  const red = flat("#aa2211"),
    green = flat("#22aa11"),
    stone = flat("#888888"),
    other = flat("#123456");
  folding.register(red, "flat", red.diffuse, make);
  folding.register(green, "flat", green.diffuse, make);
  folding.register(stone, "stone", stone.diffuse, () => flat("#ffffff"));
  const a = w.place(1, red),
    b = w.place(2, green),
    c = w.place(3, red),
    s = w.place(4, stone),
    o = w.place(5, other);
  w.batcher.generate([w.group]);
  // red + green in one batch, stone alone, other alone.
  expect(batches(w.batcher, w.group)).toHaveLength(3);
  const family = folding.familyMaterial("flat");
  for (const mi of [a, b, c]) expect(mi.material).toBe(family);
  expect(family.diffuseVertexColor).toBe(true);
  // The batch copies the first instance's shader defines: they must say
  // "vertex colours", or the family shader drops them (every tint white).
  for (const mi of [a, b, c]) expect((mi as unknown as { _shaderDefs: number })._shaderDefs & pc.SHADERDEF_VCOLOR).toBeTruthy();
  expect(family.diffuse.r).toBe(1);
  expect(s.material).toBe(stone);
  expect(s.mesh).toBe(w.mesh);
  expect(o.material).toBe(other);
  // One coloured copy per colour, reused.
  expect(a.mesh).toBe(c.mesh);
  expect(a.mesh).not.toBe(b.mesh);
  const colours: number[] = [];
  a.mesh!.getColors(colours);
  expect(colours[0]).toBeCloseTo(red.diffuse.r ** 2.2, 6);
  expect(colours[1]).toBeCloseTo(red.diffuse.g ** 2.2, 6);
  expect(colours[3]).toBe(1);
});

test("a coloured copy keeps every stream and the indices, and multiplies colours the material used", () => {
  const device = new pc.NullGraphicsDevice();
  const source = new pc.Mesh(device);
  source.setPositions([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  source.setNormals([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  source.setUvs(0, [0, 0, 1, 0, 0, 1]);
  source.setColors32([255, 128, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
  source.setIndices([0, 1, 2]);
  source.update(pc.PRIMITIVE_TRIANGLES);
  const copy = colouredCopy(device, source, [0.5, 0.25, 1], true)!;
  const p: number[] = [],
    uv: number[] = [],
    c: number[] = [],
    i: number[] = [];
  copy.getPositions(p);
  copy.getUvs(0, uv);
  copy.getColors(c);
  copy.getIndices(i);
  expect(p).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  expect(uv).toEqual([0, 0, 1, 0, 0, 1]);
  expect(i).toEqual([0, 1, 2]);
  expect(c[0]).toBeCloseTo(0.5, 5);
  expect(c[1]).toBeCloseTo(0.25 * (128 / 255), 5);
  expect(c[2]).toBeCloseTo(0, 5);
  expect(c[8]).toBeCloseTo(0, 5);
  const plain = colouredCopy(device, source, [0.5, 0.25, 1], false)!;
  plain.getColors(c);
  expect(c.slice(0, 4).map((v) => Math.round(v * 100) / 100)).toEqual([0.5, 0.25, 1, 1]);
});
