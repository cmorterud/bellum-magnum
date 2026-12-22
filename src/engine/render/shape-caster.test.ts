import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../../../tools/model-scene";
import { castAs, castingShape } from "./shape-caster";

function world() {
  const { r, destroy } = modelScene(),
    app = r.app,
    layer = app.scene.layers.getLayerById(pc.LAYERID_WORLD)!;
  const part = (look: Partial<pc.StandardMaterial> = {}) => {
    const mesh = pc.Mesh.fromGeometry(app.graphicsDevice, new pc.BoxGeometry()),
      material = Object.assign(new pc.StandardMaterial(), look);
    mesh.incRefCount();
    return { mesh, material };
  };
  const show = (parts: ReturnType<typeof part>[]) => {
    const entity = new pc.Entity("dropped");
    entity.addComponent("render", { meshInstances: parts.map((p) => new pc.MeshInstance(p.mesh, p.material, entity)), castShadows: true });
    app.root.addChild(entity);
    return entity;
  };
  // What the model scene brings along is left out of every count.
  const all = () => (layer as unknown as { shadowCasters: pc.MeshInstance[] }).shadowCasters,
    before = new Set([...all(), ...layer.meshInstances]),
    casters = () => all().filter((m) => !before.has(m)),
    drawn = () => (layer.meshInstances as pc.MeshInstance[]).filter((m) => !before.has(m));
  return { app, part, show, casters, drawn, destroy };
}

test("several plain parts cast one shape that follows the entity, and it goes with the entity", () => {
  const w = world(),
    glass = w.part({ alphaTest: 0.5 }),
    parts = [w.part(), w.part(), w.part(), glass],
    shape = castingShape(w.app.graphicsDevice, parts)!,
    entity = w.show(parts);
  expect(w.casters()).toHaveLength(4);
  const cast = castAs(w.app, entity, shape, new pc.StandardMaterial(), 3);
  cast(true);
  cast(true);
  // The three plain parts share a caster; the one with holes keeps its own.
  expect(w.casters()).toHaveLength(2);
  const own = w.casters().find((m) => m.mesh === shape)!;
  expect(own.mesh!.primitive[0].count).toBe(parts[0].mesh.primitive[0].count * 3);
  expect(own.shadowCascadeMask).toBe(3);
  expect(w.drawn()).toHaveLength(4);
  expect(w.drawn().includes(own)).toBe(false);
  entity.setPosition(5, 0, 0);
  expect(own.aabb.center.x).toBeCloseTo(5);
  cast(false);
  expect(w.casters().some((m) => m.mesh === shape)).toBe(false);
  cast(true);
  entity.destroy();
  expect(w.casters()).toHaveLength(0);
  // The shape outlives one weapon: the next of its kind takes it.
  expect(shape.vertexBuffer).toBeTruthy();
  w.destroy();
});

test("a single plain part keeps casting for itself", () => {
  const w = world();
  expect(castingShape(w.app.graphicsDevice, [w.part(), w.part({ alphaTest: 0.5 })])).toBeUndefined();
  w.destroy();
});
