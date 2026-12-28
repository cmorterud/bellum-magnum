import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { buildFieldGun, setFieldGunView, warmGunSeat } from "./render/emplacements";

import type { RenderScene } from "./render/scene";

type Skin = pc.SkinInstance & { bones: pc.GraphNode[] };
type World = pc.Layer & { shadowCasters: pc.MeshInstance[] };

// Every corner of these meshes in the world, to a tenth of a millimetre, in no particular order.
function corners(instances: pc.MeshInstance[]) {
  const found: string[] = [],
    v = new pc.Vec3();
  for (const { mesh, node, skinInstance } of instances) {
    const at: number[] = [],
      bone: number[] = [],
      index: number[] = [];
    mesh!.getPositions(at);
    mesh!.getIndices(index);
    if (skinInstance) mesh!.getVertexStream(pc.SEMANTIC_BLENDINDICES, bone);
    for (const i of index) {
      const place = skinInstance ? (skinInstance as Skin).bones[bone[i]] : node;
      place.getWorldTransform().transformPoint(v.set(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]), v);
      found.push([v.x, v.y, v.z].map((n) => (Math.round(n * 1e4) / 1e4 + 0).toFixed(4)).join());
    }
  }
  return found.sort();
}

function scene() {
  const { r, destroy } = modelScene(),
    { app } = r;
  app._batcher = new pc.BatchManager(app.graphicsDevice, app.root, app.scene);
  const world = app.scene.layers.getLayerById(pc.LAYERID_WORLD) as World,
    before = { drawn: world.meshInstances.length, casting: world.shadowCasters.filter((m) => m.castShadow).length };
  const gun = buildFieldGun(r, "test gun", "fk96"),
    parts = (gun.root.findComponents("render") as pc.RenderComponent[]).flatMap((c) => c.meshInstances);
  return {
    r,
    gun,
    parts,
    before,
    drawn: () => world.meshInstances.slice(before.drawn),
    casting: () => world.shadowCasters.filter((m) => m.castShadow).slice(before.casting),
    destroy,
  };
}

test("a field gun is the same shape in a few meshes and one shadow, however it is laid", () => {
  const { gun, parts, drawn, casting, destroy } = scene();
  for (const pose of [
    () => {},
    () => {
      gun.root.setPosition(40, 3, -12);
      gun.yaw.setLocalEulerAngles(0, 25, 0);
      gun.barrel.setLocalEulerAngles(9, 0, 0);
      gun.slide.setLocalPosition(0, 0, 0.4);
      gun.loading!.door.setLocalEulerAngles(0, -125, 0);
      gun.loading!.round.setLocalScale(1, 1, 1);
    },
  ]) {
    pose();
    expect(corners(drawn())).toEqual(corners(parts));
    expect(corners(casting())).toEqual(corners(parts.filter((p) => p.castShadow)));
  }
  expect(drawn().length).toBeLessThanOrEqual(9);
  // What casts no shadow of its own as a part casts none here either, so all that is left is the one shape.
  expect(casting()).toHaveLength(1);
  destroy();
});

test("its layer sees it part by part in his own materials, and then it is one again", () => {
  const { r, gun, parts, drawn, casting, destroy } = scene(),
    together = drawn().length,
    own = parts.map((p) => p.material);
  setFieldGunView(r, gun, true);
  expect(new Set(drawn())).toEqual(new Set(parts));
  expect(parts.some((p, i) => p.material !== own[i])).toBe(true);
  setFieldGunView(r, gun, false);
  expect(drawn()).toHaveLength(together);
  expect(casting()).toHaveLength(1);
  expect(corners(drawn())).toEqual(corners(parts));
  expect(parts.map((p) => p.material)).toEqual(own);
  destroy();
});

test("nothing of it is left behind", () => {
  const { r, gun, drawn, casting, destroy } = scene();
  gun.root.destroy();
  r.app.batcher.updateAll();
  expect(drawn()).toEqual([]);
  expect(casting()).toEqual([]);
  destroy();
});

test("the warm-up shows a field gun as its layer sees it, where the map has one", () => {
  const { r, gun, drawn, destroy } = scene(),
    guns = (weaponId: string, field?: object) => ({ emplacements: new Map([[1, { weaponId, field }]]) }) as unknown as RenderScene;
  gun.root.destroy();
  expect(warmGunSeat(r, guns("Vickers"))).toBeUndefined();
  const seat = warmGunSeat(r, guns("7.7 cm FK 96 n.A.", {}))!,
    parts = (seat.root.findComponents("render") as pc.RenderComponent[]).flatMap((c) => c.meshInstances);
  expect(seat.near).toBe(true);
  expect(new Set(drawn())).toEqual(new Set(parts));
  seat.root.destroy();
  r.app.batcher.updateAll();
  expect(drawn()).toEqual([]);
  destroy();
});
