import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { InstancedCopies, ViewTest } from "./instanced-copies";

function world() {
  const device = new pc.NullGraphicsDevice(),
    scene = new pc.Scene(device);
  scene.layers = new pc.LayerComposition();
  const layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers.pushOpaque(layer);
  const part = () => {
    const mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry());
    mesh.incRefCount();
    return { mesh, material: new pc.StandardMaterial() };
  };
  const place = (x: number, z = 0) => new pc.Mat4().setTranslate(x, 0, z).data;
  const at = (mi: pc.MeshInstance) => {
    const m = new Float32Array(mi.instancingData!.vertexBuffer!.lock() as ArrayBuffer);
    return Array.from({ length: mi.instancingCount }, (_, i) => m[i * 16 + 12]);
  };
  return { copies: new InstancedCopies({ graphicsDevice: device, scene } as unknown as pc.AppBase, "rifles"), layer, part, place, at };
}

test("every copy of a thing in view is one draw a mesh, and one out of view is left out", () => {
  const w = world(),
    rifle = [w.part(), w.part()],
    club = [w.part()];
  for (const x of [1, 2, 3]) w.copies.add(rifle, w.place(x), 1);
  w.copies.add(club, w.place(2), 1);
  w.copies.flush({ sees: (x) => x > 1 });
  const [stock, barrel, stick] = w.layer.meshInstances;
  expect(w.layer.meshInstances).toHaveLength(3);
  expect(w.at(stock)).toEqual([2, 3]);
  expect(w.at(barrel)).toEqual([2, 3]);
  expect(w.at(stick)).toEqual([2]);
  // The same again if nothing is added, and afresh once told to start.
  w.copies.flush();
  expect(w.at(stock)).toEqual([1, 2, 3]);
  w.copies.start();
  w.copies.add(rifle, w.place(7), 1);
  w.copies.flush();
  expect(w.at(stock)).toEqual([7]);
  expect(stick.visible).toBe(false);
  w.copies.destroy();
  expect(w.layer.meshInstances).toHaveLength(0);
});

test("makes room for more copies than it began with", () => {
  const w = world(),
    rifle = [w.part()],
    where = Array.from({ length: 40 }, (_, x) => x);
  for (const x of where) w.copies.add(rifle, w.place(x), 1);
  w.copies.flush();
  expect(w.at(w.layer.meshInstances[0])).toEqual(where);
});

test("a camera sees what is ahead of it, and what reaches into its view", () => {
  // Looking down -z, 90 degrees across.
  const view = new ViewTest().look({
    projectionMatrix: new pc.Mat4().setPerspective(90, 1, 0.1, 100),
    viewMatrix: new pc.Mat4(),
  } as unknown as pc.CameraComponent);
  expect(view.sees(0, 0, -10, 1)).toBe(true);
  expect(view.sees(0, 0, 10, 1)).toBe(false);
  expect(view.sees(12, 0, -10, 1)).toBe(false);
  expect(view.sees(12, 0, -10, 3)).toBe(true);
});
