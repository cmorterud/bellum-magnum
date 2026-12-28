// New ground opened a patch at a time over several ticks: a mine's crater
// (src/mine.ts), and what a battlefield's great moment leaves (src/moments.ts).
// Twenty shells' craters' worth of earth in one tick would stall the battle.
import {
  applyCoverChanges,
  destructiblesNear,
  setCoverDamage,
  type Crater,
  type DestructionChange,
  type DestructionState,
  type Point,
} from "./destruction";
import { cutCells, terrainPatchSize, terrainResolution, updateTerrainCutGrid, type MapDefinition } from "./map";
import { mineRim, mineShape, type MineTile } from "./mine-shape";
import { tileCells } from "./moment-ground";
import { recordTerrainChange } from "./terrain-changes";

/** One patch. The first of a crater takes everything that stood within `out` of it and the wire within `wire`, and leaves `crater`. */
export function openTile(
  map: MapDefinition,
  tile: MineTile,
  at: Point,
  sweep?: { out: number; wire: number; crater: (state: DestructionState) => Crater },
): DestructionChange | null {
  const state = map.destruction;
  if (!state) return null;
  const objects: DestructionChange["objects"] = [],
    wire: string[] = [];
  if (sweep) {
    for (const o of destructiblesNear(state, at, sweep.out))
      if (o.stage !== 2 && Math.hypot(o.original.x - at.x, o.original.z - at.z) < sweep.out) objects.push({ id: o.id, hp: 0, stage: 2 });
    for (const b of map.wireBelts ?? []) if (!state.wire?.[b.id] && Math.hypot(b.x - at.x, b.z - at.z) < sweep.wire) wire.push(b.id);
    for (const id of wire) (state.wire ??= {})[id] = true;
  }
  const terrain = tileCells(map, tile),
    patches = new Set<string>(),
    bounds: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  const cells = cutCells(terrain);
  for (const [i, { key, depth }] of terrain.entries()) {
    const x = cells[i * 3],
      z = cells[i * 3 + 1],
      wx = x * terrainResolution,
      wz = z * terrainResolution;
    state.cuts[key] = depth;
    bounds[0] = Math.min(bounds[0], wx);
    bounds[1] = Math.max(bounds[1], wx);
    bounds[2] = Math.min(bounds[2], wz);
    bounds[3] = Math.max(bounds[3], wz);
    // A cell on a patch's edge shapes its neighbour too.
    for (let dx = -1; dx <= 1; dx += 2)
      for (let dz = -1; dz <= 1; dz += 2)
        patches.add(
          `${Math.floor(((x + dx) * terrainResolution) / terrainPatchSize)},${Math.floor(((z + dz) * terrainResolution) / terrainPatchSize)}`,
        );
  }
  if (!terrain.length && !objects.length && !wire.length) return null;
  if (terrain.length) {
    const previous = state.terrainRevision ?? state.revision;
    state.terrainRevision = previous + 1;
    recordTerrainChange(state, previous, bounds);
    updateTerrainCutGrid(map, previous, cells);
  }
  const failingBefore = new Set(Object.keys(state.failing ?? {}));
  const raised: string[] = [],
    collapses = applyCoverChanges(map, objects, at, terrain.length ? bounds : undefined, raised);
  // Nothing is left lying where the charge was: no heap of what fell, no log.
  if (sweep)
    for (const id of raised) {
      const o = state.objects[id],
        change = objects.find((q) => q.id === id);
      if (!change || Math.hypot(o.original.x - at.x, o.original.z - at.z) >= sweep.out) continue;
      change.hp = 0;
      change.stage = 2;
      setCoverDamage(map, o, change);
    }
  const failing = Object.keys(state.failing ?? {}).filter((id) => !failingBefore.has(id));
  const crater = sweep?.crater(state) ?? null;
  if (crater) state.craters.push(crater);
  for (const key of patches) state.patches[key] = true;
  state.revision++;
  return {
    revision: state.revision,
    kind: "mine",
    mine: { ...tile },
    ...(collapses.length ? { collapses } : {}),
    ...(failing.length ? { failing } : {}),
    ...(wire.length ? { wire } : {}),
    at: { ...at },
    crater,
    terrain,
    objects,
    patches: [...patches],
  };
}

export function openMineTile(map: MapDefinition, tile: MineTile, at: Point, first: boolean): DestructionChange | null {
  const out = mineRim(map) + mineShape.crest;
  const sweep = {
    out,
    wire: out + mineShape.skirt * 0.7,
    crater: (state: DestructionState) => ({
      id: state.craters.length + 1,
      ...at,
      radius: mineRim(map),
      depth: (map.terrain?.bankHeight ?? 0) - mineShape.floor,
    }),
  };
  return openTile(map, tile, at, first ? sweep : undefined);
}
