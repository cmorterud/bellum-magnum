import { exposedEarth, soilColor } from "./battlefield-look";
import {
  groundHeight,
  coastDistance,
  terrainCut,
  authoredTerrainCut,
  runtimeCutRelief,
  terrainPatchSize,
  terrainResolution,
  type MapDefinition,
} from "./map";
import type { DestructionChange } from "./destruction";

export interface TerrainGeometry {
  positions: number[];
  indices: number[];
  colors: number[];
  uvs: number[];
}
export function terrainPatchKeys(map: MapDefinition) {
  const keys: string[] = [];
  // A map in the sky has no ground mesh or collider at all.
  if (map.sky) return keys;
  for (let x = Math.floor(-map.width / 2 / terrainPatchSize); x < map.width / 2 / terrainPatchSize; x++)
    for (let z = Math.floor(-map.depth / 2 / terrainPatchSize); z < map.depth / 2 / terrainPatchSize; z++)
      // Open sea needs no ground mesh or collider; keep a margin for the cliff.
      if (!map.coast || coastDistance((x + 0.5) * terrainPatchSize, (z + 0.5) * terrainPatchSize, map) > -terrainPatchSize * 1.5)
        keys.push(`${x},${z}`);
  return keys;
}
// Baked sky visibility (visual upgrades idea 3): how much of the sky a point
// on the ground sees past the earth around it, from heights sampled every
// half metre out to 1.5 m (a trench's width), each sample read only when a
// vertex first needs it, so flat ground with few vertices costs little. Trench floors, the feet of walls and crater bowls
// darken; open ground stays as it was. Works on every graphics level, where
// SSAO only runs on Medium and High, and costs the GPU nothing: it rides in
// the vertex colours. Cells cached between rebuilds keep their shade, so a
// fresh crater darkens its own bowl but not an untouched cell beside it.
export const skyShadeRules = { spacing: 0.5, radii: [0.5, 1, 1.5], directions: 8, strength: 0.6, floor: 0.42 };
export function skyShade(height: (x: number, z: number) => number, x0: number, x1: number, z0: number, z1: number) {
  const { spacing, radii, directions, strength, floor } = skyShadeRules,
    reach = radii[radii.length - 1];
  const ox = Math.floor((x0 - reach) / spacing) * spacing,
    oz = Math.floor((z0 - reach) / spacing) * spacing;
  const columns = Math.ceil((x1 + reach - ox) / spacing) + 1,
    rows = Math.ceil((z1 + reach - oz) / spacing) + 1;
  // Float64, so a sample reads back exactly as first computed whatever the
  // order vertices ask for it (cached cells must match a cold build).
  const grid = new Float64Array(columns * rows).fill(NaN);
  const offsets = radii.flatMap((radius) =>
    Array.from({ length: directions }, (_, i) => {
      const a = (i / directions) * Math.PI * 2;
      return { dx: Math.cos(a) * radius, dz: Math.sin(a) * radius, radius, dir: i };
    }),
  );
  // Flat arrays and the sample cache read inline: this runs for every vertex.
  const count = offsets.length,
    offsetX = Float64Array.from(offsets, (o) => o.dx),
    offsetZ = Float64Array.from(offsets, (o) => o.dz),
    offsetRadius = Float64Array.from(offsets, (o) => o.radius),
    offsetDir = Int32Array.from(offsets, (o) => o.dir);
  const steepest = new Float32Array(directions),
    // A sine that should be nought is not quite: a half stays a half.
    settled = 1e-9;
  // Nearly every vertex lies on a sample or half way between two, and all of a
  // kind look at the same samples from where they are: how far on each is in the grid.
  const steps = [0, 1, 2, 3].map((kind) =>
    Int32Array.from(
      offsets,
      ({ dx, dz }) => Math.round(dx / spacing + (kind & 1) / 2 + settled) + Math.round(dz / spacing + (kind >> 1) / 2 + settled) * columns,
    ),
  );
  const width = x1 - x0,
    depth = z1 - z0;
  return (x: number, y: number, z: number) => {
    steepest.fill(0);
    const halfX = ((x - ox) / spacing) * 2,
      halfZ = ((z - oz) / spacing) * 2;
    if (x - x0 >= 0 && x - x0 <= width && z - z0 >= 0 && z - z0 <= depth && Number.isInteger(halfX) && Number.isInteger(halfZ)) {
      const from = (halfZ >> 1) * columns + (halfX >> 1),
        step = steps[(halfX & 1) | ((halfZ & 1) << 1)];
      for (let k = 0; k < count; k++) {
        const i = from + step[k];
        let h = grid[i];
        if (h !== h) {
          const c = i % columns;
          h = grid[i] = height(ox + c * spacing, oz + ((i - c) / columns) * spacing);
        }
        const rise = (h - y) / offsetRadius[k],
          dir = offsetDir[k];
        if (rise > steepest[dir]) steepest[dir] = rise;
      }
    } else
      for (let k = 0; k < count; k++) {
        const c = Math.round((x + offsetX[k] - ox) / spacing),
          r = Math.round((z + offsetZ[k] - oz) / spacing);
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        const i = r * columns + c;
        let h = grid[i];
        if (h !== h) h = grid[i] = height(ox + c * spacing, oz + r * spacing);
        const rise = (h - y) / offsetRadius[k],
          dir = offsetDir[k];
        if (rise > steepest[dir]) steepest[dir] = rise;
      }
    let hidden = 0;
    for (let i = 0; i < directions; i++) hidden += steepest[i] / Math.sqrt(1 + steepest[i] * steepest[i]);
    return Math.max(floor, 1 - (strength * hidden) / directions);
  };
}
// Pauses after each two-metre cell it has to shape anew, so a caller can spread
// a patch over several frames (TerrainGeometryCache.prepare).
function* shapeTerrain(map: MapDefinition, key: string, cells?: Map<string, TerrainGeometry>): Generator<void, TerrainGeometry, void> {
  const [ix, iz] = key.split(",").map(Number);
  const x0 = Math.max(-map.width / 2, ix * terrainPatchSize),
    x1 = Math.min(map.width / 2, (ix + 1) * terrainPatchSize);
  const z0 = Math.max(-map.depth / 2, iz * terrainPatchSize),
    z1 = Math.min(map.depth / 2, (iz + 1) * terrainPatchSize);
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  // Adjacent quads repeatedly probe the same side of shared corners. Cache
  // exact coordinates only for this build; the next blast gets fresh samples.
  // Keep opposite epsilon probes distinct so authored cliffs stay vertical.
  const heights = new Map<number, Map<number, number>>();
  let rowAt = NaN,
    row!: Map<number, number>;
  const height = (x: number, z: number) => {
    if (x !== rowAt) {
      const known = heights.get(x);
      row = known ?? new Map();
      if (!known) heights.set(x, row);
      rowAt = x;
    }
    let y = row.get(z);
    if (y === undefined) {
      y = groundHeight(x, z, map);
      row.set(z, y);
    }
    return y;
  };
  const shade = map.terrain ? skyShade(height, x0, x1, z0, z1) : undefined;
  const paint = (x: number, y: number, z: number, dark: boolean) => {
    if (map.terrain) {
      // Slumped earth (a negative cut, D3 PR 2) is bare earth too.
      const dug = terrainCut(x, z, map),
        cut = Math.abs(dug);
      // A deep fall of earth is every layer mixed, not a cut's one band of clay.
      const [r, g, b] = soilColor(x, y, z, dark, dug < -1 ? Math.max(0.2, 0.8 + (dug + 1) * 0.4) : cut),
        k = shade!(x, y, z);
      return [r * k, g * k, b * k, exposedEarth(cut, dark)];
    }
    const color = [0.46, 0.49, 0.43].map(
      (v) =>
        (v * Math.max(0.45, 1 - Math.abs(terrainCut(x, z, map)) * 1.5 - authoredTerrainCut(x, z, map) * 0.65) * (dark ? 0.7 : 1)) ** 2.2,
    );
    color.push(1);
    return color;
  };
  // Four quads of open ground meet in a corner, and have one colour there.
  const corners = new Map<number, Map<number, { y: number; color: number[] }>>();
  const cornerColor = (x: number, y: number, z: number) => {
    let row = corners.get(x);
    if (!row) corners.set(x, (row = new Map()));
    const known = row.get(z);
    if (known?.y === y) return known.color;
    const color = paint(x, y, z, false);
    row.set(z, { y, color });
    return color;
  };
  const quad = (points: number[][], dark = false) => {
    const start = positions.length / 3;
    const acrossX = Math.abs(points[1][0] - points[0][0]) > Math.abs(points[1][2] - points[0][2]);
    for (const [x, y, z] of points) {
      uvs.push((dark ? (acrossX ? x : z) : x) / 3, (dark ? y : z) / 3);
      positions.push(x, y, z);
      const color = dark ? paint(x, y, z, true) : cornerColor(x, y, z);
      colors.push(color[0], color[1], color[2], color[3]);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const epsilon = 0.00001;
  // Refine only the two-meter cells touched by excavation, not the whole patch.
  const refined = new Set<string>();
  const refine = (wx: number, wz: number) => {
    for (const dx of [0, -epsilon])
      for (const dz of [0, -epsilon]) refined.add(`${Math.floor((wx - x0 + dx) / 2)},${Math.floor((wz - z0 + dz) / 2)}`);
  };
  for (const field of [map.terrain?.relief, map.destruction]) {
    if (!field?.patches[key]) continue;
    if ("grid" in field && field.grid) {
      const grid = field.grid;
      for (let x = x0; x <= x1; x += terrainResolution)
        for (let z = z0; z <= z1; z += terrainResolution) {
          const col = x / terrainResolution - grid.originX,
            row = z / terrainResolution - grid.originZ;
          if (col >= 0 && row >= 0 && col < grid.columns && row < grid.rows && grid.values[row * grid.columns + col] !== 0) refine(x, z);
        }
    } else {
      // Probe only this patch instead of scanning every cut accumulated during
      // the entire match. Sparse samples are keyed in integer grid coordinates.
      // Shell cuts are read from the runtime grid's record of which samples
      // exist (the same keys): a string per vertex was 40% of a patch rebuild.
      const shelled = field === map.destruction ? runtimeCutRelief(map)?.grid : undefined;
      const present = shelled?.present;
      for (let gx = Math.ceil(x0 / terrainResolution); gx <= Math.floor(x1 / terrainResolution); gx++)
        for (let gz = Math.ceil(z0 / terrainResolution); gz <= Math.floor(z1 / terrainResolution); gz++) {
          const col = gx - (shelled?.originX ?? 0),
            row = gz - (shelled?.originZ ?? 0);
          const has =
            present && col >= 0 && row >= 0 && col < shelled!.columns && row < shelled!.rows
              ? present[row * shelled!.columns + col] === 1
              : Object.hasOwn(field.cuts, `${gx},${gz}`);
          if (has) refine(gx * terrainResolution, gz * terrainResolution);
        }
    }
  }
  for (let cellX = x0; cellX < x1; cellX += 2)
    for (let cellZ = z0; cellZ < z1; cellZ += 2) {
      const cellKey = `${cellX},${cellZ}`;
      const cached = cells?.get(cellKey);
      if (cached) {
        const base = positions.length / 3;
        for (const value of cached.positions) positions.push(value);
        for (const value of cached.colors) colors.push(value);
        for (const value of cached.uvs) uvs.push(value);
        for (const value of cached.indices) indices.push(value + base);
        continue;
      }
      const startVertex = positions.length / 3,
        startIndex = indices.length;
      const terrain = map.terrain;
      let authoredStep = 2;
      if (terrain && terrain.cellSize < 2) {
        const size = terrain.cellSize;
        const col = Math.floor((cellX + map.width / 2) / size);
        const row = Math.floor((cellZ + map.depth / 2) / size);
        const first = terrain.heights[row * terrain.columns + col];
        let boundary = false;
        // Both sides of a corner must have matching edge vertices. Refining
        // only the low cell leaves a diagonal gap (or false wall) where its
        // neighbor's two-meter cliff edge spans a one-meter turn.
        for (let dz = -1; dz <= 2 / size; dz++)
          for (let dx = -1; dx <= 2 / size; dx++)
            if (row + dz >= 0 && row + dz < terrain.rows && col + dx >= 0 && col + dx < terrain.columns)
              boundary ||= terrain.heights[(row + dz) * terrain.columns + col + dx] !== first;
        if (
          boundary ||
          terrain.ramps.some(
            (r) =>
              r.x + r.w / 2 > cellX - size &&
              r.x - r.w / 2 < cellX + 2 + size &&
              r.z + r.d / 2 > cellZ - size &&
              r.z - r.d / 2 < cellZ + 2 + size,
          )
        )
          authoredStep = size;
      }
      const banks = terrain?.banks;
      const rounded = banks?.cells[Math.floor((cellZ + map.depth / 2) / 2) * banks.cellColumns + Math.floor((cellX + map.width / 2) / 2)];
      const step =
        rounded || refined.has(`${Math.floor((cellX - x0) / 2)},${Math.floor((cellZ - z0) / 2)}`) ? terrainResolution : authoredStep;
      for (let x = cellX; x < Math.min(x1, cellX + 2) - epsilon; x += step)
        for (let z = cellZ; z < Math.min(z1, cellZ + 2) - epsilon; z += step) {
          const right = Math.min(x1, cellX + 2, x + step),
            back = Math.min(z1, cellZ + 2, z + step);
          const a = [x, height(x + epsilon, z + epsilon), z];
          const b = [x, height(x + epsilon, back - epsilon), back];
          const c = [right, height(right - epsilon, back - epsilon), back];
          const d = [right, height(right - epsilon, z + epsilon), z];
          quad([a, b, c, d]);
          const sides = [
            [a, d, height(x + epsilon, z - epsilon), height(right - epsilon, z - epsilon)],
            [d, c, height(right + epsilon, z + epsilon), height(right + epsilon, back - epsilon)],
            [c, b, height(right - epsilon, back + epsilon), height(x + epsilon, back + epsilon)],
            [b, a, height(x - epsilon, back - epsilon), height(x - epsilon, z + epsilon)],
          ] as const;
          for (const [p, q, lowP, lowQ] of sides)
            if ((p[1] + q[1]) / 2 > (lowP + lowQ) / 2 + 0.001) quad([p, q, [q[0], lowQ, q[2]], [p[0], lowP, p[2]]], true);
        }
      cells?.set(cellKey, {
        positions: positions.slice(startVertex * 3),
        colors: colors.slice(startVertex * 4),
        uvs: uvs.slice(startVertex * 2),
        indices: indices.slice(startIndex).map((i) => i - startVertex),
      });
      yield;
    }
  return { positions, indices, colors, uvs };
}

function buildTerrainGeometry(map: MapDefinition, key: string, cells?: Map<string, TerrainGeometry>): TerrainGeometry {
  const work = shapeTerrain(map, key, cells);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

export function terrainGeometry(map: MapDefinition, key: string): TerrainGeometry {
  return buildTerrainGeometry(map, key);
}

// Keep a bounded working set of recently rebuilt patches. Each two-meter cell
// keeps its exact topology and colors until a changed height sample can reach it.
export class TerrainGeometryCache {
  private patches = new Map<string, Map<string, TerrainGeometry>>();
  private revision: number;
  // The patch being shaped a few cells at a time, or shaped and not yet taken.
  private started?: { key: string; revision: number; work: Generator<void, TerrainGeometry, void>; data?: TerrainGeometry };
  constructor(
    private map: MapDefinition,
    // Up to a third of a megabyte each. Shells fall close together, so few more are ever asked for again.
    private capacity = 16,
  ) {
    this.revision = this.currentRevision();
  }
  private currentRevision() {
    return this.map.destruction?.terrainRevision ?? this.map.destruction?.revision ?? 0;
  }
  invalidate(change: Pick<DestructionChange, "terrain">) {
    const revision = this.currentRevision();
    if (revision === this.revision) return;
    if (revision !== this.revision + 1 || !change.terrain.length) this.patches.clear();
    else {
      let minX = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxZ = -Infinity;
      for (const edit of change.terrain) {
        const [x, z] = edit.key.split(",").map((v) => Number(v) * terrainResolution);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      // Bilinear height/color sampling, opposite-side cliff probes, and the
      // reach of the baked sky shade (skyShadeRules).
      const pad = terrainResolution + skyShadeRules.radii[skyShadeRules.radii.length - 1] + skyShadeRules.spacing + 0.0001;
      for (const cells of this.patches.values())
        for (const key of cells.keys()) {
          const [x, z] = key.split(",").map(Number);
          if (x <= maxX + pad && x + 2 >= minX - pad && z <= maxZ + pad && z + 2 >= minZ - pad) cells.delete(key);
        }
    }
    this.revision = revision;
  }
  private cellsOf(key: string) {
    if (this.currentRevision() !== this.revision) {
      this.patches.clear();
      this.revision = this.currentRevision();
    }
    const cells = this.patches.get(key) ?? new Map<string, TerrainGeometry>();
    this.patches.delete(key);
    this.patches.set(key, cells);
    if (this.patches.size > this.capacity) this.patches.delete(this.patches.keys().next().value!);
    return cells;
  }
  // Shapes the patch until `stop` says so, at least one cell a call; true once
  // build(key) has nothing left to shape. A blast part way starts it over,
  // keeping every finished cell the blast cannot reach.
  prepare(key: string, stop: () => boolean): boolean {
    let started = this.started;
    if (started?.key !== key || started.revision !== this.currentRevision()) {
      const cells = this.cellsOf(key);
      started = this.started = { key, revision: this.revision, work: shapeTerrain(this.map, key, cells) };
    }
    while (!started.data) {
      const step = started.work.next();
      if (step.done) started.data = step.value;
      else if (stop()) return false;
    }
    return true;
  }
  build(key: string) {
    const cells = this.cellsOf(key),
      started = this.started;
    if (started?.key === key) {
      this.started = undefined;
      if (started.data && started.revision === this.revision) return started.data;
    }
    return buildTerrainGeometry(this.map, key, cells);
  }
}
