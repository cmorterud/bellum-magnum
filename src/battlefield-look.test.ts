import { expect, it } from "vitest";
import { Entity, calculateNormals, calculateTangents } from "playcanvas";
import { lookNoise, surfacePixels, dustPixels, overcastPixels } from "./battlefield-look";
import { terrainGeometry } from "./terrain-geometry";
import { runtimeMap, grenadeExplosionProfile } from "./destruction";
import { trenchMap } from "./trench-map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { Renderer } from "./rendering";

it("keeps procedural surfaces periodic across negative world coordinates with valid normal maps", () => {
  for (const x of [-8, -3.4, -0.001, 0, 1.6, 7.9]) expect(lookNoise(x, 2.4, 8)).toBeCloseTo(lookNoise(x + 8, 2.4, 8), 10);
  // A tile's own table holds what the untiled noise works out, and its two sides may differ.
  for (const x of [0, 0.3, 6.9]) expect(lookNoise(x, 3.4, 8, 5)).toBe(lookNoise(x, 3.4));
  expect(lookNoise(2.3, -1.6, 8, 5)).toBeCloseTo(lookNoise(2.3, 3.4, 8, 5), 10);
  for (const kind of ["mud", "wood"] as const) {
    const a = surfacePixels(kind, 32),
      b = surfacePixels(kind, 32);
    expect(a.diffuse).toEqual(b.diffuse);
    for (let i = 0; i < a.normal.length; i += 4) {
      const n = [a.normal[i], a.normal[i + 1], a.normal[i + 2]].map((v) => (v / 255) * 2 - 1);
      expect(Math.hypot(...n)).toBeCloseTo(1, 1);
      expect(a.diffuse[i + 3]).toBe(255);
    }
  }
  const dust = dustPixels(32);
  for (let i = 0; i < 32; i++) for (const at of [i, 31 * 32 + i, i * 32, i * 32 + 31]) expect(dust[at * 4 + 3]).toBe(0);
  expect(dust[(16 * 32 + 16) * 4 + 3]).toBeGreaterThan(40);
});
it("places cloud variation above the horizon while matching distant fog below it", () => {
  const sky = overcastPixels(64, 32);
  const row = (y: number) => Array.from({ length: 64 }, (_, x) => sky[(y * 64 + x) * 4]);
  expect(Math.max(...row(2)) - Math.min(...row(2))).toBeGreaterThan(10);
  expect(new Set(row(25)).size).toBe(1);
  expect(row(25)[0]).toBe(164);
});

it("gives ground and vertical trench faces finite texture coordinates/tangents after excavation without moving collision vertices", () => {
  const g = new Game(new WorldCollision(trenchMap), false, 1000, 12345, undefined, { map: trenchMap });
  const before = terrainGeometry(g.map, "-3,-1");
  g.explode({ x: -19, y: 0.9, z: -1 }, 0, "blue", {
    ...grenadeExplosionProfile,
    damage: 0,
  });
  for (const key of ["-3,-1", "-2,-1"]) {
    const data = terrainGeometry(g.map, key),
      normals = calculateNormals(data.positions, data.indices);
    const tangents = calculateTangents(data.positions, normals, data.uvs, data.indices);
    expect(data.uvs.length).toBe((data.positions.length / 3) * 2);
    expect([...data.uvs, ...tangents, ...data.colors].every(Number.isFinite)).toBe(true);
    for (let i = 0; i < data.uvs.length; i += 8) {
      const u = data.uvs.slice(i, i + 8);
      expect(Math.max(...u.filter((_, i) => i % 2 === 0)) - Math.min(...u.filter((_, i) => i % 2 === 0))).toBeGreaterThan(0);
      expect(Math.max(...u.filter((_, i) => i % 2 === 1)) - Math.min(...u.filter((_, i) => i % 2 === 1))).toBeGreaterThan(0);
    }
  }
  expect(terrainGeometry(runtimeMap(trenchMap), "-3,-1").positions).toEqual(before.positions);
});
it("keeps dust cards facing the camera at any roll", () => {
  type Harness = { camera: Entity; faceCamera(e: Entity, roll: number): void };
  const r = Object.create(Renderer.prototype) as Harness;
  r.camera = new Entity("camera");
  r.camera.setEulerAngles(-20, 47, 0);
  const card = new Entity("card");
  for (const roll of [0, 37, 90, 180, 270]) {
    r.faceCamera(card, roll);
    expect(Math.abs(card.up.dot(r.camera.forward))).toBeCloseTo(1, 5);
  }
});
