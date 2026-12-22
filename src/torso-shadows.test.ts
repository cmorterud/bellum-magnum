import * as pc from "playcanvas";
import { expect, test } from "vitest";
import { modelScene } from "../tools/model-scene";
import { InstancedCasters } from "./engine/render/instanced-casters";
import { castTorsos } from "./render/soldier-build";

test("each torso casts once, near men in their own shape and far ones in their kit's", () => {
  const { r, p, destroy } = modelScene(undefined, 1);
  r.torsoShapes = new WeakMap();
  r.farTorsos = new Map();
  r.torsoShadows = new InstancedCasters(r.app);
  // The faces follow the soldier's id.
  for (const id of [2, 3, 4, 5, 6, 7, 8]) r.createSoldier({ ...p, id });
  const layer = r.app.scene.layers.getLayerById(pc.LAYERID_WORLD) as unknown as { shadowCastersSet: Set<pc.MeshInstance> };
  const torsos = r.soldiers.map((rig: { upper: pc.Entity }) => rig.upper.render!.meshInstances[0]) as pc.MeshInstance[],
    meshes = new Set(torsos.map((t) => t.mesh)),
    shared = () => [...layer.shadowCastersSet].filter((m) => m.node.name === "instanced shadows" && m.visible),
    cast = () => shared().reduce((n, m) => n + m.instancingCount, 0);
  expect(meshes.size).toBeGreaterThan(1);
  castTorsos(r);
  expect(torsos.some((t) => layer.shadowCastersSet.has(t))).toBe(false);
  expect(new Set(shared().map((m) => m.mesh))).toEqual(meshes);
  expect(cast()).toBe(torsos.length);
  for (const rig of r.soldiers) rig.farDetail = true;
  castTorsos(r);
  expect(shared()).toHaveLength(1);
  expect(cast()).toBe(torsos.length);
  // A soldier scaled out of sight takes his shadow with him.
  r.people[0].setLocalScale(0, 0, 0);
  castTorsos(r);
  expect(cast()).toBe(torsos.length - 1);
  r.torsoShadows.destroy();
  destroy();
});
