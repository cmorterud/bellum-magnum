import { rampAlong, rampsNear, terrainResolution, type MapDefinition, type TrenchBanks } from "./map";

// Bake once, then use the same triangles for rendering, movement and Ammo.
// Floor lanes are retained; only a narrow strip of earth outside them is scooped.
export function buildTrenchBanks(map: MapDefinition): TrenchBanks {
  const t = map.terrain!,
    spacing = terrainResolution,
    originX = -map.width / 2,
    originZ = -map.depth / 2,
    columns = map.width / spacing + 1,
    rows = map.depth / spacing + 1,
    values = new Float32Array(columns * rows),
    cellColumns = map.width / 2,
    cells = new Uint8Array((cellColumns * map.depth) / 2);
  const height = (col: number, row: number) =>
    col < 0 || row < 0 || col >= t.columns || row >= t.rows ? t.bankHeight : t.heights[row * t.columns + col];
  // Only the ramps over this spot's grid cell (map.ts rampsNear), in the same order.
  const rampAt = (x: number, z: number) => {
    for (const r of rampsNear(t.ramps, x, z)) if (Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) < r.d / 2) return r;
    return undefined;
  };
  // Most of a battlefield is level bank with no trench or ramp beside it, and stays as it is.
  const still = new Uint8Array(t.columns * t.rows).fill(1);
  const near = (c0: number, c1: number, r0: number, r1: number) => {
    for (let r = Math.max(0, r0); r <= Math.min(t.rows - 1, r1); r++)
      for (let c = Math.max(0, c0); c <= Math.min(t.columns - 1, c1); c++) still[r * t.columns + c] = 0;
  };
  for (let cz = 0; cz < t.rows; cz++)
    for (let cx = 0; cx < t.columns; cx++)
      if (!(t.heights[cz * t.columns + cx] >= t.bankHeight - 0.01)) near(cx - 1, cx + 1, cz - 1, cz + 1);
  for (const r of t.ramps)
    near(
      Math.floor((r.x - r.w / 2 - originX) / t.cellSize) - 1,
      Math.floor((r.x + r.w / 2 - originX) / t.cellSize) + 1,
      Math.floor((r.z - r.d / 2 - originZ) / t.cellSize) - 1,
      Math.floor((r.z + r.d / 2 - originZ) / t.cellSize) + 1,
    );
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const x = originX + col * spacing,
        z = originZ + row * spacing,
        cx = Math.floor((x - originX) / t.cellSize),
        cz = Math.floor((z - originZ) / t.cellSize);
      if (cx < t.columns && cz < t.rows && still[cz * t.columns + cx]) {
        values[row * columns + col] = t.heights[cz * t.columns + cx];
        continue;
      }
      let y = height(cx, cz);
      const ramp = rampAt(x, z);
      if (ramp) y = ramp.low + (ramp.high - ramp.low) * Math.max(0, Math.min(1, 0.5 + rampAlong(ramp, x, z) * ramp.direction));
      // Slow, fixed variation changes shoulder width, not the floor route or depth.
      const radius = 0.72 + 0.08 * Math.sin(x * 0.43 + z * 0.19) * Math.sin(z * 0.63 - x * 0.17);
      if (!ramp && y >= t.bankHeight - 0.01)
        for (let iz = cz - 1; iz <= cz + 1; iz++)
          for (let ix = cx - 1; ix <= cx + 1; ix++) {
            const low = height(ix, iz);
            if (low >= t.bankHeight - 0.01) continue;
            const dx = Math.max(0, Math.abs(x - (originX + (ix + 0.5) * t.cellSize)) - t.cellSize / 2),
              dz = Math.max(0, Math.abs(z - (originZ + (iz + 0.5) * t.cellSize)) - t.cellSize / 2);
            // Past the shoulder the bank is whole.
            if (dx >= radius || dz >= radius) continue;
            // The low authoring cells under a rear-entry ramp are not a ditch.
            if (rampAt(originX + (ix + 0.5) * t.cellSize, originZ + (iz + 0.5) * t.cellSize)) continue;
            const u = Math.min(1, Math.hypot(dx, dz) / radius);
            y = Math.min(y, low + (t.bankHeight - low) * u * u * (3 - 2 * u));
          }
      values[row * columns + col] = y;
      // Refine both sides of altered edge vertices so adjoining patches seal.
      if (y < height(cx, cz) - 0.001)
        for (const dx of [-0.001, 0.001])
          for (const dz of [-0.001, 0.001]) {
            const c = Math.floor((x - originX + dx) / 2),
              r = Math.floor((z - originZ + dz) / 2);
            if (c >= 0 && r >= 0 && c < cellColumns && r < map.depth / 2) cells[r * cellColumns + c] = 1;
          }
    }
  return {
    originX,
    originZ,
    spacing,
    columns,
    rows,
    values,
    cellColumns,
    cells,
  };
}
