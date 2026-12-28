// The meshes of a building's pieces with the light of their rooms: worked out by
// the workers (src/surface-bake.worker.ts) while a battlefield is built, and on
// the page when a battle changes one.
import { architectureGeometry, type ArchitectureMesh, type ArchitectureSurface } from "./architecture-geometry";
import type { WallEnds } from "./broken-masonry";
import { finiteTangents } from "./engine/render/mesh-math";
import type { Box, MapDefinition } from "./map";
import { shadeArchitecture, type Opening } from "./room-light";

export interface PieceMakings {
  shape: Box;
  stage: number;
  /** What stands past its ends or edges, where it is a ruin. */
  ends?: WallEnds;
  /** The house whose rooms light it. */
  room?: { building: NonNullable<MapDefinition["buildings"]>[number]; breaches: readonly Opening[] };
}
/** One to be made, under the name its meshes go by. */
export type PiecePlan = PieceMakings & { key: string };
/** One surface of a piece, ready for the graphics card. */
export interface BuiltSheet {
  surface: ArchitectureSurface;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  tangents: Float32Array;
  indices: Uint16Array | Uint32Array;
}
export interface BuiltPiece {
  key: string;
  sheets: BuiltSheet[];
}

export function pieceSheets({ shape, stage, ends, room }: PieceMakings): ArchitectureMesh[] {
  const sheets = architectureGeometry(shape, stage, ends);
  return room ? shadeArchitecture(sheets, shape, shape.h, room.building, room.breaches) : sheets;
}

export function buildPiece(plan: PiecePlan): BuiltPiece {
  return {
    key: plan.key,
    sheets: pieceSheets(plan).map(({ surface, positions, normals, uvs, colors, indices }) => ({
      surface,
      positions: Float32Array.from(positions),
      normals: Float32Array.from(normals),
      uvs: Float32Array.from(uvs),
      colors: Float32Array.from(colors),
      tangents: finiteTangents(positions, normals, uvs, indices),
      indices: positions.length / 3 > 0xffff ? Uint32Array.from(indices) : Uint16Array.from(indices),
    })),
  };
}
