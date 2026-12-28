import { terrainPatchSize, type MapDefinition, type TerrainElevation } from "./map";

// Authored heights are immutable; explosions only subtract from them. A cached
// upper bound can reject rays above the earth without sampling every 20 cm.
const cache = new WeakMap<
  NonNullable<MapDefinition["terrain"]>,
  {
    base: number;
    columns: number;
    rows: number;
    x: number;
    z: number;
    peaks: Float32Array;
  }
>();
export function terrainRayCeiling(map: MapDefinition, minX: number, maxX: number, minZ: number, maxZ: number) {
  const t = map.terrain;
  if (!t) return 0;
  let bound = cache.get(t);
  if (!bound) {
    const x = Math.floor(-map.width / 2 / terrainPatchSize),
      z = Math.floor(-map.depth / 2 / terrainPatchSize),
      columns = Math.ceil(map.width / 2 / terrainPatchSize) - x,
      rows = Math.ceil(map.depth / 2 / terrainPatchSize) - z,
      peaks = new Float32Array(columns * rows);
    let base = t.bankHeight;
    for (const height of t.heights) base = Math.max(base, height);
    for (const ramp of t.ramps) base = Math.max(base, ramp.high, ramp.low);
    // Each patch's highest rolling-ground sample, plus (separately, since the
    // two add) its highest hillside sample: a bound that stays above both.
    const patchPeaks = (field: NonNullable<typeof t.elevation>) => {
      const out = new Float32Array(columns * rows);
      for (let row = 0; row < field.rows; row++)
        for (let col = 0; col < field.columns; col++) {
          const height = field.values[row * field.columns + col];
          if (height <= 0) continue;
          const wx = field.originX + col * field.spacing,
            wz = field.originZ + row * field.spacing;
          for (const dx of [0, -0.00001])
            for (const dz of [0, -0.00001]) {
              const ix = Math.floor((wx + dx) / terrainPatchSize) - x,
                iz = Math.floor((wz + dz) / terrainPatchSize) - z;
              if (ix >= 0 && iz >= 0 && ix < columns && iz < rows) out[iz * columns + ix] = Math.max(out[iz * columns + ix], height);
            }
        }
      return out;
    };
    if (t.elevation) peaks.set(patchPeaks(t.elevation));
    if (t.hill) {
      const hill = patchPeaks(t.hill);
      for (let i = 0; i < peaks.length; i++) peaks[i] += hill[i];
    }
    bound = { base, columns, rows, x, z, peaks };
    cache.set(t, bound);
  }
  if (!t.elevation && !t.hill) return bound.base;
  let peak = 0;
  for (
    let z = Math.max(0, Math.floor(minZ / terrainPatchSize) - bound.z);
    z <= Math.min(bound.rows - 1, Math.floor(maxZ / terrainPatchSize) - bound.z);
    z++
  )
    for (
      let x = Math.max(0, Math.floor(minX / terrainPatchSize) - bound.x);
      x <= Math.min(bound.columns - 1, Math.floor(maxX / terrainPatchSize) - bound.x);
      x++
    )
      peak = Math.max(peak, bound.peaks[z * bound.columns + x]);
  return bound.base + peak;
}

// The most the ground can reach within each terrain cell, for the samples of
// a ray that pass low over the field but clear of the earth right under them.
// Blasts lower the ground, so the authored cells bound it all match, except
// where a slumped bank has filled a trench: ask raisedGround (src/map.ts) too.
export interface TerrainCeilings {
  ramps: number;
  heights: Float32Array;
  hill: TerrainElevation | undefined;
  size: number;
  x0: number;
  z0: number;
  columns: number;
  rows: number;
  tops: Float64Array;
}
// By the terrain, which every match on a map shares: each match has a map of its own, and working the table out takes 20 to 40 ms.
const ceilings = new WeakMap<NonNullable<MapDefinition["terrain"]>, TerrainCeilings>();
let lastMap: MapDefinition | undefined, lastCeilings: TerrainCeilings | undefined;
export function terrainCeilings(map: MapDefinition): TerrainCeilings | undefined {
  const t = map.terrain;
  if (!t || map.sky) return undefined;
  let bound = map === lastMap ? lastCeilings : ceilings.get(t);
  // A terrain edited in place (ramps added, as tests do) starts afresh.
  if (!bound || bound.ramps !== t.ramps.length || bound.heights !== t.heights || bound.hill !== t.hill)
    ceilings.set(t, (bound = buildCeilings(map, t)));
  lastMap = map;
  lastCeilings = bound;
  return bound;
}
export function ceilingAt(c: TerrainCeilings, x: number, z: number) {
  const col = Math.floor((x - c.x0) / c.size),
    row = Math.floor((z - c.z0) / c.size);
  return col >= 0 && row >= 0 && col < c.columns && row < c.rows ? c.tops[row * c.columns + col] : Infinity;
}
// The highest vertex of a height field that touches a rectangle; its edge
// vertices stand for the ground outside it.
function fieldPeak(field: TerrainElevation, x0: number, x1: number, z0: number, z1: number) {
  const within = (v: number, last: number) => Math.max(0, Math.min(last, v));
  const c0 = within(Math.floor((x0 - field.originX) / field.spacing), field.columns - 1),
    c1 = within(Math.ceil((x1 - field.originX) / field.spacing), field.columns - 1),
    r0 = within(Math.floor((z0 - field.originZ) / field.spacing), field.rows - 1),
    r1 = within(Math.ceil((z1 - field.originZ) / field.spacing), field.rows - 1);
  let peak = -Infinity;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) peak = Math.max(peak, field.values[r * field.columns + c]);
  return peak;
}
function buildCeilings(map: MapDefinition, t: NonNullable<MapDefinition["terrain"]>): TerrainCeilings {
  const size = t.cellSize,
    x0 = -map.width / 2,
    z0 = -map.depth / 2,
    { columns, rows } = t,
    tops = new Float64Array(columns * rows),
    margin = 0.001;
  // Authored earth heaped above its base, if any map ever has some.
  let heaped = 0;
  for (const depth of t.relief?.grid?.values ?? Object.values(t.relief?.cuts ?? {})) heaped = Math.max(heaped, -depth);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const left = x0 + col * size - margin,
        right = x0 + (col + 1) * size + margin,
        near = z0 + row * size - margin,
        far = z0 + (row + 1) * size + margin;
      // The rounded banks and the rolling ground read 0 outside their fields.
      let top = Math.max(0, t.heights[row * columns + col]);
      // A shut swing bridge's deck stands at bank height.
      if (map.canal) top = Math.max(top, t.bankHeight);
      if (t.banks) top = Math.max(top, fieldPeak(t.banks, left, right, near, far));
      if (t.elevation) top += Math.max(0, fieldPeak(t.elevation, left, right, near, far));
      tops[row * columns + col] = top;
    }
  for (const ramp of t.ramps) {
    const high = Math.max(ramp.low, ramp.high),
      c1 = Math.min(columns - 1, Math.floor((ramp.x + ramp.w / 2 + margin - x0) / size)),
      r1 = Math.min(rows - 1, Math.floor((ramp.z + ramp.d / 2 + margin - z0) / size));
    for (let row = Math.max(0, Math.floor((ramp.z - ramp.d / 2 - margin - z0) / size)); row <= r1; row++)
      for (let col = Math.max(0, Math.floor((ramp.x - ramp.w / 2 - margin - x0) / size)); col <= c1; col++)
        tops[row * columns + col] = Math.max(tops[row * columns + col], high);
  }
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const left = x0 + col * size - margin,
        near = z0 + row * size - margin;
      const hill = t.hill ? fieldPeak(t.hill, left, left + size + 2 * margin, near, near + size + 2 * margin) : 0;
      tops[row * columns + col] += hill + heaped + margin;
    }
  return { ramps: t.ramps.length, heights: t.heights, hill: t.hill, size, x0, z0, columns, rows, tops };
}
