import * as pc from "playcanvas";
import { afterEach, expect, test } from "vitest";
import { installMovingCasters, movingCasterRules, type Plainer } from "./moving-casters";
import { installShownParts } from "./shown-parts";

type Commands = { count: number; impl: { glCounts: Int32Array; glOffsetsBytes: Int32Array } };
type Skin = pc.SkinInstance & { bones: pc.GraphNode[]; boneTexture: unknown };

// A field of soldiers 10 m apart along x, each of a body and a helmet of
// different materials, a see-through veil and a badge that casts nothing.
function field(
  count = 6,
  merged = true,
  plainer?: Plainer,
  ball: pc.Geometry = new pc.SphereGeometry({ latitudeBands: 6, longitudeBands: 6 }),
) {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world"),
    scene = new pc.Scene(device);
  // What the WebGL device keeps for a draw in several stretches.
  Object.assign(device, {
    createDrawCommandImpl: () => ({
      allocate(n: number) {
        Object.assign(this, { glCounts: new Int32Array(n), glOffsetsBytes: new Int32Array(n) });
      },
      add(this: Commands["impl"], i: number, n: number, _: number, from: number) {
        this.glCounts[i] = n;
        this.glOffsetsBytes[i] = from;
      },
    }),
  });
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const batcher = new pc.BatchManager(device, root, scene),
    group = batcher.addGroup("soldiers", true, 500)!.id,
    app = { batcher, root, scene, graphicsDevice: device } as unknown as pc.AppBase,
    lists = installShownParts(app, [group]);
  if (merged) installMovingCasters(app, [group], lists, plainer);
  const material = (alphaTest = 0) => {
    const m = new pc.StandardMaterial();
    m.alphaTest = alphaTest;
    m.update();
    return m;
  };
  const kinds = [
    { mesh: new pc.BoxGeometry(), material: material(), y: 1, casts: true },
    { mesh: ball, material: material(), y: 2, casts: true },
    { mesh: new pc.PlaneGeometry(), material: material(0.5), y: 1.5, casts: true },
    { mesh: new pc.BoxGeometry(), material: material(), y: 1.2, casts: false },
  ].map((k) => ({ ...k, mesh: pc.Mesh.fromGeometry(device, k.mesh) }));
  for (const k of kinds) k.mesh.incRefCount();
  const soldiers = Array.from({ length: count }, (_, i) => {
    const soldier = new pc.Entity(`soldier-${i}`);
    root.addChild(soldier);
    soldier.setPosition(i * 10, 0, 0);
    const box = new pc.BoundingBox(new pc.Vec3(i * 10, 1, 0), new pc.Vec3(1, 1.5, 1));
    for (const k of kinds) {
      const node = new pc.Entity("part");
      soldier.addChild(node);
      node.setLocalPosition(0, k.y, 0);
      const instance = new pc.MeshInstance(k.mesh, k.material, node);
      instance.castShadow = k.casts;
      instance.shadowCascadeMask = 3;
      instance.aabb = box;
      (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
      Object.assign(node, { render: { batchGroupId: group, meshInstances: [instance], removeFromLayers: () => {} } });
      batcher.insert("render", group, node);
    }
    return soldier;
  });
  const internals = batcher as unknown as {
    updateAll(): void;
    generate(ids: number[]): void;
    _batchList: { meshInstance: pc.MeshInstance }[];
  };
  // Every triangle drawn into the shadow map of a camera looking down on x = at, in the world.
  const cast = (at: number, reach: number) => {
    const camera = new pc.Camera(device),
      node = new pc.GraphNode("sun");
    camera.projection = pc.PROJECTION_ORTHOGRAPHIC;
    camera.orthoHeight = reach;
    camera.aspectRatio = 1;
    camera.nearClip = 0.01;
    camera.farClip = 2e4;
    camera.node = node;
    node.setPosition(at, 1e4, 0);
    node.setEulerAngles(-90, 0, 0);
    (camera as unknown as { updateFrustum(): void }).updateFrustum();
    const out: string[] = [];
    let draws = 0;
    for (const m of (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters) {
      if (!m.castShadow || !(m as unknown as { _isVisible(c: pc.Camera): boolean })._isVisible(camera)) continue;
      draws++;
      const skin = m.skinInstance as Skin,
        at: number[] = [],
        bones: number[] = [],
        index: number[] = [],
        mesh = m.mesh!;
      mesh.getPositions(at);
      mesh.getVertexStream(pc.SEMANTIC_BLENDINDICES, bones);
      (mesh.indexBuffer[0] as pc.IndexBuffer & { readData(o: number[]): number }).readData(index);
      const commands = (m as unknown as { getDrawCommands(c: pc.Camera): Commands | undefined }).getDrawCommands(camera),
        spans = commands
          ? Array.from({ length: commands.count }, (_, i) => [commands.impl.glOffsetsBytes[i], commands.impl.glCounts[i]])
          : [[0, mesh.primitive[0].count]];
      const v = new pc.Vec3();
      for (const [from, n] of spans)
        for (let i = from; i < from + n; i += 3)
          out.push(
            [0, 1, 2]
              .map((c) => {
                const k = index[i + c];
                skin.bones[bones[k]].getWorldTransform().transformPoint(v.set(at[k * 3], at[k * 3 + 1], at[k * 3 + 2]), v);
                return [v.x, v.y, v.z].map((n) => n.toFixed(3)).join(",");
              })
              .join(" "),
          );
    }
    // A hidden soldier may stay in his batch's list for a while, collapsed to a point.
    const covers = (t: string) => new Set(t.split(" ")).size > 1;
    return { triangles: out.filter(covers).sort(), draws };
  };
  // Those of the soldiers near x = at.
  const near = (all: string[], at: number, reach: number) => all.filter((t) => Math.abs(Number(t.split(",")[0]) - at) < reach);
  // The batches still cast in the first frame with the merged mesh.
  const settle = () => {
    internals.updateAll();
    internals.updateAll();
  };
  return { soldiers, cast, near, settle, batcher: internals, group, drawn: () => internals._batchList.map((b) => b.meshInstance) };
}

const { piece } = movingCasterRules;
afterEach(() => {
  movingCasterRules.piece = piece;
});

test("every shadow map gets the triangles it got before, in fewer draws, and only of the soldiers in it", () => {
  const apart = field(6, false),
    merged = field();
  for (const f of [apart, merged]) {
    f.soldiers[2].setLocalScale(0, 0, 0);
    f.soldiers[4].setPosition(41, 0, 2);
    f.soldiers[4].setEulerAngles(0, 70, 0);
    f.settle();
  }
  for (const [at, reach] of [
    [25, 200],
    [0, 3],
    [35, 8],
  ]) {
    const before = apart.cast(at, reach),
      after = merged.cast(at, reach);
    expect(before.draws).toBe(3);
    expect(after.draws).toBe(2);
    expect(merged.near(after.triangles, at, reach)).toEqual(apart.near(before.triangles, at, reach));
    if (reach < 10) expect(after.triangles.length).toBeLessThan(before.triangles.length);
    else expect(after.triangles).toEqual(before.triangles);
  }
});

test("a shadow map with no soldier in it draws none", () => {
  const f = field();
  f.settle();
  expect(f.cast(500, 5).draws).toBe(0);
  for (const s of f.soldiers) s.setLocalScale(0, 0, 0);
  f.settle();
  expect(f.cast(25, 200).draws).toBe(0);
});

test("the batches share one palette, and new batches cast until their merged shape is made, a piece a frame", () => {
  // Two soldiers of a box and a small ball to a piece.
  movingCasterRules.piece = 600;
  const f = field();
  f.settle();
  const skins = new Set(f.drawn().map((m) => m.skinInstance));
  expect(skins.size).toBe(1);
  const before = f.cast(25, 200),
    pieces = before.draws - 1;
  expect(pieces).toBeGreaterThan(2);
  // A cascade over one soldier needs only the piece he is in.
  expect(f.cast(0, 3).draws).toBe(2);
  f.batcher.generate([f.group]);
  expect(([...skins][0] as Skin).boneTexture).toBeNull();
  for (let frame = 1; frame <= pieces + 1; frame++) {
    f.batcher.updateAll();
    const now = f.cast(25, 200);
    expect([...new Set(now.triangles)]).toEqual([...new Set(before.triangles)]);
    expect(now.draws).toBe(frame < pieces ? 3 : frame === pieces ? 3 + pieces : before.draws);
  }
  expect(f.cast(25, 200)).toEqual(before);
});

test("new batches in the middle of that start it afresh, and hidden ones cast nothing", () => {
  movingCasterRules.piece = 600;
  const f = field();
  f.settle();
  const before = f.cast(25, 200);
  f.batcher.generate([f.group]);
  f.batcher.updateAll();
  f.batcher.generate([f.group]);
  for (let frame = 0; frame < before.draws; frame++) f.batcher.updateAll();
  expect(f.cast(25, 200)).toEqual(before);
  for (const m of f.drawn()) m.visible = false;
  f.batcher.updateAll();
  expect(f.cast(25, 200).draws).toBe(0);
});

test("a part with a plainer model casts through it, on the same bone", () => {
  const plain = pc.Mesh.fromGeometry(new pc.NullGraphicsDevice(), new pc.BoxGeometry()),
    // The ball has one; the body's is no plainer than he is.
    f = field(3, true, () => plain),
    // Where the ball was a box from the start.
    boxes = field(3, true, undefined, new pc.BoxGeometry()),
    full = field(3);
  for (const g of [f, boxes, full]) {
    g.soldiers[1].setEulerAngles(0, 30, 0);
    g.settle();
  }
  for (const [at, reach] of [
    [10, 200],
    [20, 3],
  ])
    expect(f.cast(at, reach)).toEqual(boxes.cast(at, reach));
  expect(f.cast(10, 200).triangles.length).toBeLessThan(full.cast(10, 200).triangles.length);
});
