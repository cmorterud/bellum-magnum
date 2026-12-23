import "./physics-ready.fixture";
import { it, expect } from "vitest";
import { Entity } from "playcanvas";
import { TerrainPhysics, terrainTriangleBudget } from "./physics";
import type { TerrainGeometry } from "./terrain-geometry";

// A flat square of n x n cells at height y: 2 n² triangles.
function sheet(n: number, y: number, at = 0) {
  const positions: number[] = [],
    indices: number[] = [];
  for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) positions.push((x / n) * 8 - 4 + at, y, (z / n) * 8 - 4);
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const a = z * (n + 1) + x;
      indices.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) } as unknown as TerrainGeometry;
}
const shifted = ({ positions }: TerrainGeometry, by: number) => (positions as unknown as Float32Array).map((v, i) => (i % 3 ? v : v + by));
const heightAt = (physics: TerrainPhysics) => 5 - 10 * physics.ray({ x: 0.3, y: 5, z: 0.2 }, { x: 0.3, y: -5, z: 0.2 });

it("the physics engine's memory grows with the ground, which stays solid", () => {
  const heap = () => (globalThis as unknown as { Ammo: { HEAP8: Int8Array } }).Ammo.HEAP8.length,
    before = heap(),
    physics = new TerrainPhysics(),
    root = new Entity(),
    patch = sheet(50, 1);
  try {
    // 300,000 triangles, three quarters of what Spring Offensive loads.
    for (let i = 0; i < 60; i++)
      expect(physics.setPatch(`${i}`, i ? { ...patch, positions: shifted(patch, i * 8) } : patch, root)).toBe(true);
    expect(physics.triangles).toBe(300_000);
    expect(heap()).toBeGreaterThan(before);
    expect(heightAt(physics)).toBeCloseTo(1, 3);
  } finally {
    physics.destroy();
  }
});

it("the ground's collision never takes more triangles than its share of the memory", () => {
  // Spring Offensive loads some 413,000 and a barrage adds 2,000 a second:
  // its share leaves a long battle's worth.
  expect(terrainTriangleBudget()).toBeGreaterThan(2_000_000);
  const physics = new TerrainPhysics(),
    root = new Entity();
  try {
    physics.budget = 300;
    expect(physics.setPatch("a", sheet(8, 0), root)).toBe(true);
    expect(physics.setPatch("b", sheet(8, 0, 20), root)).toBe(true);
    expect(physics.triangles).toBe(256);
    // A crater's finer patch would pass the budget: the old shape stays.
    expect(physics.setPatch("a", sheet(10, -1), root)).toBe(false);
    expect(physics.refused).toBe(1);
    expect(physics.triangles).toBe(256);
    expect(heightAt(physics)).toBeCloseTo(0, 3);
    // A patch no finer than before still changes.
    expect(physics.setPatch("a", sheet(8, -1), root)).toBe(true);
    expect(heightAt(physics)).toBeCloseTo(-1, 3);
    expect(physics.setPatch("c", sheet(2, 0, 40), root)).toBe(true);
    expect(physics.triangles).toBe(264);
  } finally {
    physics.destroy();
  }
});
