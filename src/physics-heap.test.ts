import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Entity } from "playcanvas";
import { physicsHeapBytes, physicsHeapPlugin } from "../tools/physics-heap-plugin";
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
const heightAt = (physics: TerrainPhysics) => 5 - 10 * physics.ray({ x: 0.3, y: 5, z: 0.2 }, { x: 0.3, y: -5, z: 0.2 });

it("the build gives the physics engine a 256 MB heap, and says so if the library changes shape", () => {
  const id = "node_modules/sync-ammo/dist/ammo.module.js",
    plugin = physicsHeapPlugin();
  const made = plugin.transform(readFileSync(id, "utf8"), "/somewhere/" + id);
  expect(made?.code.startsWith(`const t={INITIAL_MEMORY:${physicsHeapBytes}};!function`)).toBe(true);
  expect(physicsHeapBytes).toBe(256 * 1024 * 1024);
  expect(plugin.transform("export const a = 1;", "/src/physics.ts")).toBeNull();
  expect(() => plugin.transform("var Module = {};", "/x/" + id)).toThrow(/sync-ammo changed shape/);
});

it("the ground's collision never takes more triangles than its share of the heap", () => {
  // Spring Offensive loads some 413,000 and a barrage adds 2,000 a second:
  // the 256 MB heap's share leaves a long battle's worth.
  expect(terrainTriangleBudget(256 * 1024 * 1024)).toBeGreaterThan(2_000_000);
  expect(terrainTriangleBudget(64 * 1024 * 1024) * 90).toBeLessThan(64 * 1024 * 1024);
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
