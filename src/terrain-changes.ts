// Where the ground changed, revision by revision (2026-12-18 performance pass).
//
// A shell bumps the destruction state's terrainRevision, and everything that
// reads the ground (the tactical map's relief, the flag rings, settled
// debris) used to redo its whole job on every bump: during a barrage that
// was a fresh 256x256 relief raster, every ring strip re-laid and every chip
// re-sampled, several times a second, for one crater. This log keeps the
// area each revision touched so they can redo just that.
//
// It is a side table, outside the state: snapshots, replays and the
// simulation never see it. Anything it cannot answer (a revision older than
// the log, or a bump that recorded nothing) answers undefined, and callers
// then redo everything as before.
import type { DestructionState } from "./destruction";

// Metres: [minX, maxX, minZ, maxZ] of the cut cells.
export type TerrainArea = readonly [number, number, number, number];
type Log = { entries: { revision: number; area: TerrainArea }[] };

const keep = 64;
const logs = new WeakMap<DestructionState, Log>();

// Call where terrainRevision moves from `previous` to `previous + 1`.
export function recordTerrainChange(state: DestructionState, previous: number, area: TerrainArea) {
  let log = logs.get(state);
  if (!log) logs.set(state, (log = { entries: [] }));
  log.entries.push({ revision: previous + 1, area: [area[0], area[1], area[2], area[3]] });
  if (log.entries.length > keep) log.entries.splice(0, log.entries.length - keep);
}

// The areas changed after `since` up to the state's current revision, or
// undefined when the log cannot account for every revision in between.
export function terrainChangesSince(state: DestructionState | undefined, since: number): TerrainArea[] | undefined {
  if (!state) return undefined;
  const now = state.terrainRevision ?? state.revision;
  if (now === since) return [];
  if (now < since) return undefined;
  const entries = logs.get(state)?.entries;
  if (!entries) return undefined;
  const areas: TerrainArea[] = [];
  let expected = since + 1;
  for (const e of entries) {
    if (e.revision <= since) continue;
    if (e.revision !== expected) return undefined;
    areas.push(e.area);
    expected++;
  }
  return expected === now + 1 ? areas : undefined;
}

// Whether a circle (x, z, radius) comes within `pad` metres of any area.
export function nearTerrainChange(areas: readonly TerrainArea[], x: number, z: number, radius: number, pad: number) {
  const reach = radius + pad;
  for (const [x0, x1, z0, z1] of areas) if (x >= x0 - reach && x <= x1 + reach && z >= z0 - reach && z <= z1 + reach) return true;
  return false;
}
