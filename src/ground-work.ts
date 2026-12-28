// Reshaping the ground after a shell: a patch's surface, its light (normals
// and tangents) and the craters' marks painted into its colours, from the
// authored map and every cut made so far. The page does it itself
// (src/render/destruction.ts), or a worker does with its own copy of the
// ground (src/ground-worker), and both get the same numbers.
import { paintCraterMarks, type CraterSoil } from "./crater-marks";
import type { Crater, DestructionChange, DestructionState } from "./destruction";
import { patchStamp, vertexNormals, vertexTangents } from "./engine/render/mesh-math";
import { groundSheet } from "./ground-sheet";
import { cutCells, updateTerrainCutGrid, type MapDefinition } from "./map";
import { TerrainGeometryCache, terrainGeometry, type TerrainGeometry } from "./terrain-geometry";
import { invalidateTerrainNormals, terrainNormals } from "./terrain-shading";

/** The ground's state apart from the authored map: what `terrainRevision` counts. */
export interface GroundCuts {
  revision: number;
  cuts: Record<string, number>;
  patches: Record<string, true>;
  swings?: Record<string, true>;
}
/** The parts of a map that its ground's height and look are worked out from. */
export interface GroundMap extends Pick<MapDefinition, "id" | "width" | "depth" | "sky" | "canal" | "terrain"> {
  soil: CraterSoil;
}
export type GroundEdit = Pick<DestructionChange, "terrain" | "patches" | "swings">;

/** A patch ready to collide with and to draw. */
export interface GroundPatch {
  key: string;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  tangents?: Float32Array;
  colors: Float32Array;
  indices: Uint16Array | Uint32Array;
  /** What it collides as, where it has no sheer drop. */
  heights?: Float32Array;
  stamp?: readonly [all: number, triangles: number];
}

export const groundRevision = (map: Pick<MapDefinition, "destruction">) =>
  map.destruction?.terrainRevision ?? map.destruction?.revision ?? 0;

export function groundMap(map: MapDefinition, soil: CraterSoil): GroundMap {
  const { id, width, depth, sky, canal, terrain } = map;
  // Authored craters are read from their numeric grid; the table it was made
  // from, a key per quarter metre, would only slow the copy to the worker.
  const relief = terrain?.relief?.grid ? { ...terrain.relief, cuts: {} } : terrain?.relief;
  return { id, width, depth, sky, canal, terrain: terrain && { ...terrain, relief }, soil };
}
export function groundCuts(map: MapDefinition): GroundCuts {
  const state = map.destruction;
  return { revision: groundRevision(map), cuts: state?.cuts ?? {}, patches: state?.patches ?? {}, swings: state?.swings };
}

/** A shaped patch's normals, tangents and painted colours. `keep`: it may be shaped again after a blast. */
export function lightGround(
  map: MapDefinition,
  data: TerrainGeometry,
  craters: readonly Crater[] | undefined,
  soil: CraterSoil,
  keep = true,
) {
  const normals = terrainNormals(map, data, vertexNormals(data.positions, data.indices), keep);
  return {
    normals,
    tangents: map.terrain ? vertexTangents(data.positions, normals, data.uvs, data.indices) : undefined,
    colors: paintCraterMarks(data.positions, data.colors, craters, soil, !!map.terrain),
  };
}

/** Its own copy of a battlefield's ground, kept up with the battle's cuts. */
export class GroundShaper {
  private readonly map: MapDefinition;
  private readonly soil: CraterSoil;
  private cache!: TerrainGeometryCache;
  /** `once`: each patch is shaped one time, so nothing is kept for the next. */
  constructor(
    ground: GroundMap,
    cuts: GroundCuts,
    private readonly once = false,
  ) {
    const { soil, ...authored } = ground;
    this.soil = soil;
    this.map = { ...authored, name: "", navSpacing: 1, spawn: { blue: { x: 0, z: 0 }, red: { x: 0, z: 0 } }, sectors: [], boxes: [] };
    this.restore(cuts);
  }
  /** Starts over from all the cuts at once. */
  restore({ revision, cuts, patches, swings }: GroundCuts) {
    this.map.destruction = { revision, terrainRevision: revision, cuts, patches, swings, objects: {}, craters: [] };
    this.cache = new TerrainGeometryCache(this.map);
  }
  /** One change's cuts, as replayDestruction makes them on a co-op client. */
  change({ terrain, patches, swings }: GroundEdit) {
    const state = this.map.destruction as DestructionState;
    for (const id of swings ?? []) (state.swings ??= {})[id] = true;
    for (const key of patches) state.patches[key] = true;
    if (!terrain.length) return;
    for (const { key, depth } of terrain) state.cuts[key] = depth;
    const previous = groundRevision(this.map);
    state.terrainRevision = previous + 1;
    updateTerrainCutGrid(this.map, previous, cutCells(terrain));
    invalidateTerrainNormals(this.map, { terrain });
    this.cache.invalidate({ terrain });
  }
  shape(key: string, craters?: readonly Crater[]): GroundPatch {
    const data = this.once ? terrainGeometry(this.map, key) : this.cache.build(key),
      { normals, tangents, colors } = lightGround(this.map, data, craters, this.soil, !this.once);
    const positions = Float32Array.from(data.positions),
      shaped = {
        positions,
        normals: Float32Array.from(normals),
        uvs: Float32Array.from(data.uvs),
        tangents,
        colors: Float32Array.from(colors),
        indices: positions.length / 3 > 0xffff ? Uint32Array.from(data.indices) : Uint16Array.from(data.indices),
      },
      triangles = patchStamp(shaped.indices);
    return {
      key,
      ...shaped,
      heights: groundSheet(this.map, key, data.positions),
      // The page asks it instead of going through every number: most of what taking up a patch cost it.
      stamp: [patchStamp(positions, shaped.normals, shaped.uvs, tangents, shaped.colors) ^ triangles, triangles],
    };
  }
}
