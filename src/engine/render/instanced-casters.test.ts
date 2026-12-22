import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { InstancedCasters, instancedCasterRules } from "./instanced-casters";

function world() {
  const device = new pc.NullGraphicsDevice(),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const shadows = new InstancedCasters({ graphicsDevice: device, scene } as unknown as pc.AppBase);
  const mesh = () => {
    const m = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
    m.incRefCount();
    return m;
  };
  const material = new pc.StandardMaterial();
  const model = (of: pc.Mesh, x: number) => {
    const node = new pc.Entity("torso");
    node.setPosition(x, 1, 0);
    const mi = new pc.MeshInstance(of, material, node);
    mi.shadowCascadeMask = 3;
    return mi;
  };
  const casters = () => [...(layer as unknown as { shadowCastersSet: Set<pc.MeshInstance> }).shadowCastersSet];
  // Where each instance a caster draws stands.
  const at = (mi: pc.MeshInstance) => {
    const m = new Float32Array(mi.instancingData!.vertexBuffer!.lock() as ArrayBuffer);
    return Array.from({ length: mi.instancingCount }, (_, i) => m[i * 16 + 12]);
  };
  return { shadows, mesh, model, casters, at, layer };
}

test("models of one mesh cast as instances of one shadow-only caster, where they stand", () => {
  const w = world(),
    rifleman = w.mesh(),
    medic = w.mesh(),
    models = [w.model(rifleman, 1), w.model(medic, 2), w.model(rifleman, 5)];
  for (const m of models) w.shadows.add(m);
  w.shadows.flush();
  const [a, b] = w.casters();
  expect(w.casters()).toHaveLength(2);
  expect(w.layer.meshInstances).toHaveLength(0);
  expect(w.at(a)).toEqual([1, 5]);
  expect(w.at(b)).toEqual([2]);
  expect(a.shadowCascadeMask).toBe(3);
  // Cascades are fitted to their casters' bounds, so these must hold every instance.
  expect(a.aabb.getMin().x).toBeCloseTo(0.5);
  expect(a.aabb.getMax().x).toBeCloseTo(5.5);
  models[0].node.setPosition(-4, 1, 0);
  w.shadows.add(models[0]);
  w.shadows.flush();
  expect(w.at(a)).toEqual([-4]);
  expect(a.visible).toBe(true);
  expect(b.visible).toBe(false);
});

test("models hidden or scaled away cast nothing", () => {
  const w = world(),
    mesh = w.mesh(),
    hidden = w.model(mesh, 1),
    away = w.model(mesh, 2);
  hidden.visible = false;
  away.node.setLocalScale(0, 0, 0);
  w.shadows.add(hidden);
  w.shadows.add(away);
  w.shadows.flush();
  expect(w.casters()).toHaveLength(0);
});

test("a full group grows without losing anyone, and an idle one is let go", () => {
  const w = world(),
    mesh = w.mesh(),
    many = Array.from({ length: instancedCasterRules.room * 2 + 3 }, (_, i) => w.model(mesh, i));
  for (const m of many) w.shadows.add(m);
  w.shadows.flush();
  expect(w.casters()).toHaveLength(1);
  expect(w.at(w.casters()[0])).toEqual(many.map((_, i) => i));
  for (let i = 0; i <= instancedCasterRules.keep; i++) w.shadows.flush();
  expect(w.casters()).toHaveLength(0);
  expect(mesh.vertexBuffer).toBeTruthy();
  w.shadows.add(many[7]);
  w.shadows.flush();
  expect(w.at(w.casters()[0])).toEqual([7]);
  w.shadows.destroy();
  expect(w.casters()).toHaveLength(0);
});
