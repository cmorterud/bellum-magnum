// A patch of ground as a sheet of heights, one every quarter metre, which the
// physics takes up far faster than triangles (TerrainPhysics.setHeights in
// src/physics.ts). A sheet cannot drop straight down, so a patch with a trench
// wall or a bank's edge has none and stays triangles.
import { groundHeight, terrainPatchSize, terrainResolution, type MapDefinition } from "./map";

/** Heights along a side of a patch, its two edges included. */
export const groundSheetSide = terrainPatchSize / terrainResolution + 1;

/** Its heights, row by row along x, or undefined where a corner of its surface stands off them. */
export function groundSheet(map: MapDefinition, key: string, corners: ArrayLike<number>): Float32Array | undefined {
  const [x0, z0] = key.split(",").map((n) => Number(n) * terrainPatchSize),
    heights = new Float32Array(groundSheetSide * groundSheetSide).fill(NaN),
    height = (column: number, row: number) => {
      const at = row * groundSheetSide + column;
      if (Number.isNaN(heights[at])) heights[at] = groundHeight(x0 + column * terrainResolution, z0 + row * terrainResolution, map);
      return heights[at];
    };
  for (let i = 0; i < corners.length; i += 3) {
    const column = (corners[i] - x0) / terrainResolution,
      row = (corners[i + 2] - z0) / terrainResolution,
      c = Math.round(column),
      r = Math.round(row);
    if (c < 0 || r < 0 || c >= groundSheetSide || r >= groundSheetSide) return undefined;
    if (Math.abs(column - c) > 0.001 || Math.abs(row - r) > 0.001 || Math.abs(corners[i + 1] - height(c, r)) > 0.01) return undefined;
  }
  for (let r = 0; r < groundSheetSide; r++) for (let c = 0; c < groundSheetSide; c++) height(c, r);
  return heights;
}
