// A piece cut out of a bigger battlefield, to be fought over by itself: the
// same ground, trenches, trees and ruins, moved so that the piece has its own
// middle at 0, 0 (src/souville-map.ts, Verdun's west for phones). What is left
// outside the new wire is level ground, whatever was dug there.
import type { Vec } from "./engine/vec";
import {
  terrainPatchSize,
  terrainResolution,
  type Box,
  type CommunicationRoute,
  type MapDefinition,
  type TerrainElevation,
  type TerrainRelief,
  type TrenchBanks,
  type WireSegment,
} from "./map";

export interface MapCut {
  /** Where the piece's middle lies along the whole field, a multiple of 8 m: the ground's patches stay the same ones. */
  x: number;
  /** The piece, and the play area inside it. Half of each is a multiple of 8 too. */
  width: number;
  depth: number;
  play: { width: number; depth: number };
  /** Boxes kept although they stand outside the play area, by the start of their id. */
  keep?: string;
}

const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** A grid of heights over the piece alone. */
function cutGrid<T extends Omit<TerrainElevation, "spacing">>(grid: T, spacing: number, unit: number, cut: MapCut): T {
  // `unit`: metres to one of originX's own (the relief counts in samples, the rest in metres).
  const left = Math.max(grid.originX * unit, cut.x - cut.width / 2),
    right = Math.min(grid.originX * unit + (grid.columns - 1) * spacing, cut.x + cut.width / 2),
    top = Math.max(grid.originZ * unit, -cut.depth / 2),
    bottom = Math.min(grid.originZ * unit + (grid.rows - 1) * spacing, cut.depth / 2),
    col0 = Math.round((left - grid.originX * unit) / spacing),
    row0 = Math.round((top - grid.originZ * unit) / spacing),
    columns = Math.round((right - left) / spacing) + 1,
    rows = Math.round((bottom - top) / spacing) + 1,
    values = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    const from = (row0 + row) * grid.columns + col0;
    values.set(grid.values.subarray(from, from + columns), row * columns);
  }
  return { ...grid, originX: (left - cut.x) / unit, originZ: top / unit, columns, rows, values };
}

export type CutOut = Pick<
  MapDefinition,
  | "width"
  | "depth"
  | "playArea"
  | "boxes"
  | "vegetation"
  | "terrain"
  | "woodland"
  | "wireBelts"
  | "navigationPoints"
  | "mine"
  | "moment"
  | "cutAt"
>;

/** Cuts the piece out. The whole field is left as it was. */
export function cutOut(whole: MapDefinition, cut: MapCut): CutOut {
  const t = whole.terrain!,
    { x: dx, width, depth, play } = cut;
  const at = <T extends Vec>(p: T): T => ({ ...p, x: p.x - dx });
  const inPlay = (p: Vec, room = 0) => Math.abs(p.x - dx) <= play.width / 2 + room && Math.abs(p.z) <= play.depth / 2 + room;
  const pieces = <T extends Vec>(list: readonly T[] | undefined, room = 0): T[] => (list ?? []).filter((p) => inPlay(p, room)).map(at);
  const boxes = (list: readonly Box[] | undefined): Box[] =>
    (list ?? []).filter((b) => inPlay(b) || (cut.keep && b.id?.startsWith(cut.keep))).map(at);
  const routes = (list: readonly CommunicationRoute[] | undefined): CommunicationRoute[] =>
    (list ?? [])
      .filter((r) => r.points.every((p) => inPlay(p)))
      .map((r) => {
        const points = r.points.map(at);
        return { ...r, points, entrance: points[0] };
      });
  // Ground dug past the new wire is filled in again, from a strip that leaves the banks of what is dug inside it.
  const filled = (x: number, z: number) => Math.abs(x) > play.width / 2 + 2 || Math.abs(z) > play.depth / 2 + 2;
  const cell = t.cellSize,
    columns = width / cell,
    rows = depth / cell,
    heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const x = (col + 0.5) * cell - width / 2,
        z = (row + 0.5) * cell - depth / 2,
        c = Math.floor((x + dx + whole.width / 2) / cell),
        r = Math.floor((z + whole.depth / 2) / cell);
      heights[row * columns + col] = filled(x, z) ? t.bankHeight : t.heights[r * t.columns + c];
    }
  const elevation = t.elevation && cutGrid(t.elevation, t.elevation.spacing, 1, cut);
  const hill = t.hill && cutGrid(t.hill, t.hill.spacing, 1, cut);
  // The hills run out before the piece's own edge, so that the country beyond meets the ground level.
  for (const field of [hill, elevation])
    if (field)
      for (let row = 0; row < field.rows; row++)
        for (let col = 0; col < field.columns; col++) {
          const x = field.originX + col * field.spacing,
            z = field.originZ + row * field.spacing;
          field.values[row * field.columns + col] *= smooth((width / 2 - Math.abs(x)) / 10) * smooth((depth / 2 - Math.abs(z)) / 10);
        }
  const banks = t.banks && cutBanks(t.banks, t.bankHeight, cut, filled);
  const relief = t.relief && cutRelief(t.relief, cut);
  const woodland = whole.woodland && {
    belts: whole.woodland.belts.map(at),
    groves: whole.woodland.groves?.map(at),
    tracks: whole.woodland.tracks.map((track) => ({ ...track, points: track.points.map(at) })),
  };
  const { mine, moment } = whole;
  return {
    width,
    depth,
    playArea: { ...play },
    cutAt: dx,
    boxes: boxes(whole.boxes),
    vegetation: boxes(whole.vegetation),
    woodland,
    wireBelts: pieces<WireSegment>(whole.wireBelts),
    navigationPoints: pieces(whole.navigationPoints),
    ...(mine && moment && inPlay(mine)
      ? {
          mine: at(mine),
          moment: {
            ...moment,
            charge: at(moment.charge),
            leaves: moment.leaves.map(at),
            danger: { ...moment.danger, a: at(moment.danger.a), b: at(moment.danger.b) },
            middle: at(moment.middle),
          },
        }
      : {}),
    terrain: {
      bankHeight: t.bankHeight,
      cellSize: cell,
      columns,
      rows,
      heights,
      rectangles: pieces(t.rectangles),
      ramps: pieces(t.ramps),
      lining: pieces(t.lining),
      craters: pieces(t.craters),
      shellScars: pieces(t.shellScars),
      shelterBays: pieces(t.shelterBays),
      trenchLines: (t.trenchLines ?? [])
        .map((line) => ({ ...line, sections: pieces(line.sections) }))
        .filter((line) => line.sections.length),
      communicationRoutes: routes(t.communicationRoutes),
      branchRoutes: routes(t.branchRoutes),
      ...(banks ? { banks } : {}),
      ...(elevation ? { elevation } : {}),
      ...(hill ? { hill } : {}),
      ...(relief ? { relief } : {}),
    },
  };
}

function cutBanks(banks: TrenchBanks, level: number, cut: MapCut, filled: (x: number, z: number) => boolean): TrenchBanks {
  const grid = cutGrid(banks, banks.spacing, 1, cut),
    cellColumns = cut.width / 2,
    cells = new Uint8Array((cellColumns * cut.depth) / 2),
    col0 = (grid.originX + cut.x - banks.originX) / 2,
    row0 = (grid.originZ - banks.originZ) / 2;
  for (let row = 0; row < grid.rows; row++)
    for (let col = 0; col < grid.columns; col++)
      if (filled(grid.originX + col * grid.spacing, grid.originZ + row * grid.spacing)) grid.values[row * grid.columns + col] = level;
  for (let row = 0; row < cut.depth / 2; row++)
    for (let col = 0; col < cellColumns; col++)
      if (!filled((col + 0.5) * 2 - cut.width / 2, (row + 0.5) * 2 - cut.depth / 2))
        cells[row * cellColumns + col] = banks.cells[(row0 + row) * banks.cellColumns + col0 + col];
  return { ...grid, cellColumns, cells };
}

function cutRelief(relief: TerrainRelief, cut: MapCut): TerrainRelief {
  if (!relief.grid) throw Error("Only a field whose shell holes are in a grid can be cut");
  const spacing = terrainResolution,
    grid = cutGrid(relief.grid, spacing, spacing, cut),
    patches: Record<string, true> = {},
    shift = cut.x / terrainPatchSize;
  for (const key of Object.keys(relief.patches)) {
    const [px, pz] = key.split(",").map(Number),
      x = px - shift;
    if (Math.abs((x + 0.5) * terrainPatchSize) < cut.width / 2 && Math.abs((pz + 0.5) * terrainPatchSize) < cut.depth / 2)
      patches[`${x},${pz}`] = true;
  }
  return { cuts: {}, patches, grid };
}
