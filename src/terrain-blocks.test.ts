import { describe, expect, it } from "vitest";
import * as pc from "playcanvas";
import { boxesGeometry, mergeTerrainPatches, terrainBlockKey, type TerrainPatchArrays } from "./terrain-blocks";
import { terrainPatchSize } from "./map";
import { terrainGeometry, terrainPatchKeys } from "./terrain-geometry";
import { battlefields } from "./battlefields";

const patch = (offset: number, vertices: number): TerrainPatchArrays => ({
  positions: Array.from({ length: vertices * 3 }, (_, i) => offset + i),
  normals: Array.from({ length: vertices * 3 }, () => 1),
  uvs: Array.from({ length: vertices * 2 }, (_, i) => i),
  tangents: Array.from({ length: vertices * 4 }, () => 0.5),
  colors: Array.from({ length: vertices * 4 }, () => 0.25),
  indices: [0, 1, 2],
});

describe("terrain blocks", () => {
  it("groups 4 x 4 patches per block, negative keys included", () => {
    expect(terrainBlockKey("0,0")).toBe("0,0");
    expect(terrainBlockKey("3,3")).toBe("0,0");
    expect(terrainBlockKey("4,-1")).toBe("1,-1");
    expect(terrainBlockKey("-4,-5")).toBe("-1,-2");
    expect(terrainBlockKey("-1,0")).toBe("-1,0");
  });
  it("merges patches with offset indices, in key order", () => {
    const parts = new Map([
      ["1,0", patch(100, 3)],
      ["0,0", patch(0, 4)],
    ]);
    const merged = mergeTerrainPatches(parts);
    expect(merged.vertices).toBe(7);
    expect([...merged.indices]).toEqual([0, 1, 2, 4, 5, 6]);
    expect(merged.positions[0]).toBe(0);
    expect(merged.positions[12]).toBe(100);
    expect(merged.tangents?.length).toBe(28);
    expect(merged.indices).toBeInstanceOf(Uint16Array);
  });
  it("leaves tangents out when a patch has none", () => {
    const flat = { ...patch(0, 3), tangents: undefined };
    expect(
      mergeTerrainPatches(
        new Map([
          ["0,0", flat],
          ["1,0", patch(0, 3)],
        ]),
      ).tangents,
    ).toBeUndefined();
  });
  it("switches to 32-bit indices past 65,535 vertices", () => {
    const merged = mergeTerrainPatches(new Map([["0,0", patch(0, 70000)]]));
    expect(merged.indices).toBeInstanceOf(Uint32Array);
  });
  it("keeps every block of the biggest map within a sane vertex count", () => {
    const map = battlefields.find((m) => m.id === "spring-offensive")!;
    const blocks = new Map<string, number>();
    for (const key of terrainPatchKeys(map)) {
      const block = terrainBlockKey(key);
      blocks.set(block, (blocks.get(block) ?? 0) + terrainGeometry(map, key).positions.length / 3);
    }
    expect(blocks.size).toBeLessThan(terrainPatchKeys(map).length / 8);
    expect(Math.max(...blocks.values())).toBeLessThan(200_000);
    expect(terrainPatchSize).toBe(8);
  });
});

describe("boxes geometry", () => {
  it("places unit boxes by transform with outward normals", () => {
    const m = new pc.Mat4().setTRS(new pc.Vec3(2, 0, 0), new pc.Quat(), new pc.Vec3(2, 1, 1));
    const box = boxesGeometry([m]);
    expect(box.positions.length).toBe(24 * 3);
    expect(box.indices.length).toBe(36);
    const xs = box.positions.filter((_, i) => i % 3 === 0);
    expect(Math.min(...xs)).toBeCloseTo(1);
    expect(Math.max(...xs)).toBeCloseTo(3);
    // Each face's first triangle winds counter-clockwise seen from outside.
    for (let f = 0; f < 6; f++) {
      const [a, b, c] = box.indices.slice(f * 6, f * 6 + 3).map((i) => new pc.Vec3(...box.positions.slice(i * 3, i * 3 + 3)));
      const n = new pc.Vec3().cross(b.clone().sub(a), c.clone().sub(a)).normalize();
      const normal = new pc.Vec3(...box.normals.slice(box.indices[f * 6] * 3, box.indices[f * 6] * 3 + 3));
      expect(n.dot(normal)).toBeCloseTo(1);
    }
  });
});
