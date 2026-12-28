import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { StillCasters } from "./still-casters";
import { cameraOver, drawnBy, multiDrawDevice, stillCasters } from "./still-casters.fixture";

const look = { cull: pc.CULLFACE_NONE, cascades: 255, layers: [pc.LAYERID_WORLD] };

function world(rules = { vertices: 12, indices: 12 }) {
  const device = multiDrawDevice(),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(layer);
  const casters = new StillCasters({ graphicsDevice: device, scene } as unknown as pc.AppBase, rules);
  return { layer, casters };
}
// `count` triangles side by side, the first corner of each at x.
function strip(x: number, count = 1) {
  const positions: number[] = [];
  for (let i = 0; i < count; i++) positions.push(x, i, 0, x + 1, i, 0, x, i, 1);
  return [
    Float32Array.from(positions),
    Uint16Array.from({ length: count * 3 }, (_, i) => i),
    new pc.BoundingBox(new pc.Vec3(x, 0, 0), new pc.Vec3(1, 1, 1)),
  ] as const;
}
const first = (corners: number[][]) => corners.filter((_, i) => i % 3 === 0).map((c) => c[0]);

test("shapes cast as one draw, of those the camera sees, with neighbours in one stretch", () => {
  const { layer, casters } = world();
  for (const x of [0, 5, 90, 10]) casters.add(look).set(...strip(x));
  const [caster, ...others] = stillCasters(layer);
  expect(others).toHaveLength(0);
  expect(drawnBy(caster, cameraOver(100))).toMatchObject({ stretches: 1 });
  const near = drawnBy(caster, cameraOver(20));
  expect(near.stretches).toBe(2);
  expect(first(near.corners)).toEqual([0, 5, 10]);
  // As deep as what is drawn, no deeper.
  expect(caster.aabb.getMax().x).toBe(11);
  expect(first(drawnBy(caster, cameraOver(5)).corners)).toEqual([0, 5]);
  expect(drawnBy(caster, cameraOver(-1)).stretches).toBe(0);
});

test("a shape made of parts sends only those within reach, as deep as all of it", () => {
  const { layer, casters } = world({ vertices: 30, indices: 30 }),
    shape = casters.add(look),
    strips = [0, 40, 41, 6].map((x) => strip(x)),
    positions = Float32Array.from(strips.flatMap(([p]) => [...p])),
    whole = new pc.BoundingBox(new pc.Vec3(20, 0, 0), new pc.Vec3(22, 1, 1)),
    divide = (count = 3) => shape.divide(strips.map(([, , box]) => ({ count, box }))),
    list = Uint16Array.from({ length: 12 }, (_, i) => i);
  shape.set(positions, list, whole);
  divide();
  casters.add(look).set(...strip(7));
  const [caster] = stillCasters(layer),
    near = drawnBy(caster, cameraOver(20));
  expect(first(near.corners)).toEqual([0, 6, 7]);
  // The last part and the next shape lie side by side.
  expect(near.stretches).toBe(2);
  expect(caster.aabb.getMax().x).toBe(42);
  expect(first(drawnBy(caster, cameraOver(100)).corners)).toEqual([0, 40, 41, 6, 7]);
  // Set again, it is one piece until it says otherwise.
  shape.set(positions, list, whole);
  expect(first(drawnBy(caster, cameraOver(20)).corners)).toEqual([0, 40, 41, 6, 7]);
});

test("a shape changes in place, moves when it grows, and gives its room back", () => {
  const { layer, casters } = world(),
    a = casters.add(look),
    b = casters.add(look),
    all = () => first(stillCasters(layer).flatMap((c) => drawnBy(c, cameraOver(1000)).corners)).sort((x, y) => x - y);
  a.set(...strip(1));
  b.set(...strip(2));
  a.set(...strip(3));
  expect(all()).toEqual([2, 3]);
  // Two triangles no longer fit where the one was.
  a.set(...strip(4, 2));
  expect(all()).toEqual([2, 4, 4]);
  expect(casters.size).toBe(1);
  a.trim([3, 4, 5], 3);
  expect(all()).toEqual([2, 4]);
  a.trim([], 0);
  expect(all()).toEqual([2]);
  a.remove();
  b.remove();
  expect(stillCasters(layer)).toHaveLength(0);
  expect(casters.size).toBe(0);
  // All of a buffer is free again after any order of leaving.
  const some = [1, 2, 3, 4].map((x) => {
    const shape = casters.add(look);
    shape.set(...strip(x));
    return shape;
  });
  for (const i of [2, 0, 1]) some[i].remove();
  casters.add(look).set(...strip(9, 3));
  expect(casters.size).toBe(1);
  expect(all()).toEqual([4, 9, 9, 9]);
});

test("other cascades, faces and full buffers get a draw of their own", () => {
  const { layer, casters } = world();
  casters.add(look).set(...strip(0, 4));
  casters.add(look).set(...strip(1));
  casters.add({ ...look, cascades: 1 }).set(...strip(2));
  casters.add({ ...look, cull: pc.CULLFACE_BACK }).set(...strip(3));
  // Larger than a buffer.
  casters.add(look).set(...strip(4, 9));
  const made = stillCasters(layer);
  expect(made).toHaveLength(5);
  expect(made.map((m) => m.shadowCascadeMask)).toEqual([255, 255, 1, 255, 255]);
  expect(made.map((m) => first(drawnBy(m, cameraOver(9)).corners).length)).toEqual([4, 1, 1, 1, 9]);
});
