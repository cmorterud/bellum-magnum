import { expect, it, vi } from "vitest";
import * as pc from "playcanvas";
import { coastalFoam, coastalRules, coastalWaterNormals } from "./coastal-scenery";
import { gallipoliMap } from "./gallipoli-map";
import { coastDistance, testYard } from "./map";
import { Renderer } from "./rendering";
import { runtimeMap } from "./destruction";
import { DebrisField } from "./debris-field";

it("builds deterministic feathered wash just off the waterline", () => {
  const before = JSON.stringify(gallipoliMap.boxes),
    mesh = coastalFoam(gallipoliMap);
  expect(mesh).toEqual(coastalFoam(gallipoliMap));
  expect(mesh.indices.length).toBeGreaterThan(100);
  expect(mesh.indices.length / 3).toBeLessThan(4000);
  expect(mesh.positions.every(Number.isFinite)).toBe(true);
  expect(mesh.normals).toHaveLength(mesh.positions.length);
  expect(mesh.uvs).toHaveLength((mesh.positions.length / 3) * 2);
  expect(mesh.colors).toHaveLength((mesh.positions.length / 3) * 4);
  expect(mesh.indices.every((i) => Number.isInteger(i) && i >= 0 && i < mesh.positions.length / 3)).toBe(true);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    expect(Math.hypot(...mesh.normals.slice(i, i + 3))).toBeCloseTo(1, 5);
    expect(coastDistance(mesh.positions[i], mesh.positions[i + 2], gallipoliMap)).toBeLessThan(1.4);
  }
  expect(pc.calculateTangents(mesh.positions, mesh.normals, mesh.uvs, mesh.indices).every(Number.isFinite)).toBe(true);
  expect(new Set(mesh.colors.filter((_, i) => i % 4 === 3))).toEqual(new Set([0.75, 0]));
  expect(mesh.positions.filter((_, i) => i % 3 === 1).every((y) => y === coastalRules.seaLevel + 0.018)).toBe(true);
  expect(JSON.stringify(gallipoliMap.boxes)).toBe(before);
  expect(coastalFoam(testYard).indices).toEqual([]);
});

it("ripples the water with a varied, repeatable normal map", () => {
  const normal = coastalWaterNormals(64);
  expect(normal).toEqual(coastalWaterNormals(64));
  expect(normal).toHaveLength(64 * 64 * 4);
  expect(new Set(normal).size).toBeGreaterThan(25);
  expect([...normal].filter((_, i) => i % 4 === 3).every((n) => n === 255)).toBe(true);
});

it("draws the sea and one merged wash mesh without adding colliders or per-frame uploads", () => {
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("coast test"),
    made: pc.Entity[] = [],
    solids: boolean[] = [];
  const r = Object.create(Renderer.prototype) as any;
  Object.assign(r, {
    app: { root, graphicsDevice: device },
    map: runtimeMap(gallipoliMap),
    mapRoot: root,
    materials: new Map(),
    textures: new Map(),
    kitMeshes: new Map(),
    groundDecor: [],
    boardBatch: 3,
    batchGroup: 7,
    fallingTrees: [],
    debris: new DebrisField(),
  });
  r.cube = (
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    _tint: string,
    solid = false,
    parent = root,
  ) => {
    const e = new pc.Entity(name);
    parent.addChild(e);
    e.setLocalPosition(x, y, z);
    e.setLocalScale(w, h, d);
    Object.assign(e, { render: { meshInstances: [], enabled: true } });
    made.push(e);
    solids.push(solid);
    return e;
  };
  r.buildCoast();
  expect(solids.every((s) => !s)).toBe(true);
  expect(r.batchGroup).toBe(7);
  expect(r.kitMeshes.size).toBe(1); // the wash
  expect(made.filter((e) => e.name === "coastal foam")).toHaveLength(1);
  expect(r.textures.get("coastal ripples").width).toBe(256);
  const water = r.materials.get("coastal water"),
    foam = r.materials.get("coastal foam");
  const waterUpdate = vi.spyOn(water, "update"),
    foamUpdate = vi.spyOn(foam, "update");
  for (let i = 0; i < 60; i++) r.drawEnvironmentEffects(1 / 60);
  expect(waterUpdate.mock.calls.length).toBeGreaterThan(0);
  expect(waterUpdate.mock.calls.length).toBeLessThanOrEqual(10);
  expect(foamUpdate.mock.calls.length).toBe(waterUpdate.mock.calls.length);
  expect(water.normalMapOffset.x).toBeGreaterThan(0);
  expect(foam.opacity).toBeLessThanOrEqual(0.3);
  for (const e of made) for (const m of e.render!.meshInstances) m.destroy();
  for (const m of r.kitMeshes.values()) m.destroy();
  for (const m of r.materials.values()) m.destroy();
  for (const t of r.textures.values()) t.destroy();
  root.destroy();
  device.destroy();
});
