import { BoxGrid } from "./box-grid";
import type { Box, MapDefinition } from "./map";

// Which of a map's boxes stand near a point: the broad phase of every walk
// check. Cells list a box this far past its sides, the largest ordinary
// movement radius, so a point looks in one cell only.
export const coverCellSize = 4;
const coverReach = 0.75;
export const coverStands = 1, // supportHeight counts its top
  coverWalkable = 2,
  coverRests = 4; // it rests on others (`supports`)
// Box kinds whose tops a soldier can stand on (unless a roof).
export const solidTopKinds = new Set<string>(["masonry", "wood", "sandbag", "barrier", "rubble", "concrete", "container", "log"]);

export class CoverLookup {
  private grid: BoxGrid;
  private revision = NaN;
  // Each cell's boxes, once asked for, and the places they were read from.
  private lists: (Box[] | undefined)[] = [];
  private listed: (number[] | undefined)[] = [];
  // Each box's own numbers side by side, by its place in the grid. The map's
  // boxes have some twenty shapes (each builder adds its own fields), so
  // reading them field by field was the dearest part of a walk check. A box
  // that is gone is infinitely far away.
  x!: Float64Array;
  z!: Float64Array;
  halfW!: Float64Array;
  halfD!: Float64Array;
  base!: Float64Array;
  top!: Float64Array;
  flags!: Uint8Array;

  constructor(map: MapDefinition, revision: number) {
    this.grid = this.build(map);
    this.revision = revision;
  }
  /** The box in each place, and how many places there are. */
  get boxes() {
    return this.grid.boxes;
  }
  get used() {
    return this.grid.used;
  }

  /** A box was moved or resized in place: read them again before the next answer. */
  invalidate() {
    this.revision = NaN;
  }
  update(map: MapDefinition, revision: number) {
    if (this.revision === revision && this.grid.holds(map.boxes)) return;
    const read = (k: number, b: Box) => {
        const foot = b.baseY ?? 0;
        if (
          b.x !== this.x[k] ||
          b.z !== this.z[k] ||
          b.w / 2 !== this.halfW[k] ||
          b.d / 2 !== this.halfD[k] ||
          foot !== this.base[k] ||
          foot + b.h !== this.top[k]
        )
          this.read(k, b);
      },
      gone = (k: number) => {
        this.x[k] = this.z[k] = Infinity;
      };
    if (!this.grid.refresh(map.boxes, read, gone)) this.grid = this.build(map);
    this.revision = revision;
  }

  /** The places of the boxes near the points of a cell, or none. */
  places(cellX: number, cellZ: number): number[] | undefined {
    const at = this.cell(cellX, cellZ);
    return at < 0 ? undefined : this.grid.places[at];
  }
  /** The boxes themselves. */
  boxesAt(cellX: number, cellZ: number): Box[] | undefined {
    const at = this.cell(cellX, cellZ),
      places = at < 0 ? undefined : this.grid.places[at];
    if (!places) return undefined;
    if (this.listed[at] !== places) {
      this.listed[at] = places;
      this.lists[at] = places.map((k) => this.grid.boxes[k]!);
    }
    return this.lists[at];
  }
  private cell(cellX: number, cellZ: number) {
    const { c0, r0, columns, rows } = this.grid,
      col = cellX - c0,
      row = cellZ - r0;
    return col >= 0 && row >= 0 && col < columns && row < rows ? row * columns + col : -1;
  }

  private build(map: MapDefinition) {
    const grid = new BoxGrid(map.boxes, coverCellSize, coverReach),
      numbers = () => new Float64Array(grid.room);
    this.x = numbers();
    this.z = numbers();
    this.halfW = numbers();
    this.halfD = numbers();
    this.base = numbers();
    this.top = numbers();
    this.flags = new Uint8Array(grid.room);
    this.lists = new Array(grid.places.length);
    this.listed = new Array(grid.places.length);
    map.boxes.forEach((b, k) => this.read(k, b));
    return grid;
  }
  private read(k: number, b: Box) {
    this.x[k] = b.x;
    this.z[k] = b.z;
    this.halfW[k] = b.w / 2;
    this.halfD[k] = b.d / 2;
    this.base[k] = b.baseY ?? 0;
    this.top[k] = (b.baseY ?? 0) + b.h;
    this.flags[k] =
      (b.walkable || (solidTopKinds.has(b.kind) && b.architecture?.part !== "roof") ? coverStands : 0) |
      (b.walkable ? coverWalkable : 0) |
      (b.supports ? coverRests : 0);
  }
}
