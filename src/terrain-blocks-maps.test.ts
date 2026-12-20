import { expect, it } from "vitest";
import { terrainBlockKey } from "./engine/render/terrain-blocks";
import { terrainPatchSize } from "./map";
import { terrainGeometry, terrainPatchKeys } from "./terrain-geometry";
import { battlefields } from "./battlefields";

// The game's ground in the engine's 32 m terrain blocks (src/engine/render/terrain-blocks.ts).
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
