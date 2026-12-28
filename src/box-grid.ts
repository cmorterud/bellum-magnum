import type { Box } from "./map";

// A map's boxes by the square cells they stand in, for every "what is near
// here" and "what is along this line": on the page, in the simulation's worker
// and in a room. A shell takes a few boxes away, lowers a few and adds a heap
// of rubble. Sorting the map's thousands of boxes into cells again for that
// took 3 to 9 ms on Mons, up to three times a shell, so a grid is kept and
// only what is new about the boxes is put right.

const column = (at: number, size: number) => Math.floor(at / size);

export class BoxGrid {
  /** The box in each place, in the map's order. One that is gone leaves its place empty. */
  readonly boxes: (Box | undefined)[];
  /** Places in use, and those of them that are empty. */
  used: number;
  empty = 0;
  // First column and row, and how many. No boxes: one empty cell.
  readonly c0: number;
  readonly r0: number;
  readonly columns: number;
  readonly rows: number;
  /**
   * The places of each cell's boxes, in order. A cell's list is replaced,
   * never changed: a caller may still be going through it.
   */
  readonly places: (number[] | undefined)[];
  // The list it was read from, whole.
  private source: readonly Box[];
  private length: number;
  // Each box's cells: first and last column, first and last row.
  private readonly span: Int32Array;

  /** Cells are `size` across, and list each box that comes within `reach` of them. */
  constructor(
    list: readonly Box[],
    readonly size: number,
    readonly reach = 0,
  ) {
    const n = list.length,
      // Room for what later shells add.
      span = (this.span = new Int32Array((n + 64 + (n >> 3)) * 4));
    let c0 = n ? Infinity : 0,
      c1 = n ? -Infinity : 0,
      r0 = c0,
      r1 = c1;
    for (let k = 0; k < n; k++) {
      const b = list[k];
      c0 = Math.min(c0, (span[k * 4] = column(b.x - b.w / 2 - reach, size)));
      c1 = Math.max(c1, (span[k * 4 + 1] = column(b.x + b.w / 2 + reach, size)));
      r0 = Math.min(r0, (span[k * 4 + 2] = column(b.z - b.d / 2 - reach, size)));
      r1 = Math.max(r1, (span[k * 4 + 3] = column(b.z + b.d / 2 + reach, size)));
    }
    this.c0 = c0;
    this.r0 = r0;
    this.columns = c1 - c0 + 1;
    this.rows = r1 - r0 + 1;
    this.boxes = [...list];
    this.used = n;
    this.source = list;
    this.length = n;
    this.places = new Array(this.columns * this.rows);
    for (let k = 0; k < n; k++)
      for (let c = span[k * 4]; c <= span[k * 4 + 1]; c++)
        for (let r = span[k * 4 + 2]; r <= span[k * 4 + 3]; r++) {
          const at = (r - r0) * this.columns + (c - c0),
            cell = this.places[at];
          if (cell) cell.push(k);
          else this.places[at] = [k];
        }
  }

  /** Places there is room for before the grid has to be made again. */
  get room() {
    return this.span.length / 4;
  }

  /** Whether the list has had no box added or taken away since. One moved in place does not show. */
  holds(list: readonly Box[]) {
    return this.source === list && this.length === list.length;
  }

  /**
   * Brings the grid up to the map's list, telling `read` of every box that is
   * there and `gone` of every place that empties. False when the grid has to
   * be made again, and is of no more use.
   */
  refresh(list: readonly Box[], read?: (k: number, b: Box) => void, gone?: (k: number) => void): boolean {
    const { boxes } = this,
      clear = (k: number) => {
        this.leave(k);
        boxes[k] = undefined;
        this.empty++;
        gone?.(k);
      };
    // Both are in one order: a box in place that isn't next in the list is gone.
    let k = 0;
    for (const b of list) {
      while (k < this.used && boxes[k] !== b) {
        if (boxes[k]) clear(k);
        k++;
      }
      if (k === this.used) {
        if (k === this.room) return false;
        this.used++;
        boxes[k] = b;
        if (!this.settle(k, b, true)) return false;
      } else if (!this.settle(k, b, false)) return false;
      read?.(k, b);
      k++;
    }
    for (; k < this.used; k++) if (boxes[k]) clear(k);
    this.source = list;
    this.length = list.length;
    return this.empty <= 64 + (this.used >> 2);
  }

  // Puts a box in the cells it covers now. False when some lie outside the grid.
  private settle(k: number, b: Box, fresh: boolean) {
    const { span, size, reach, c0, r0 } = this,
      left = column(b.x - b.w / 2 - reach, size),
      right = column(b.x + b.w / 2 + reach, size),
      near = column(b.z - b.d / 2 - reach, size),
      far = column(b.z + b.d / 2 + reach, size),
      i = k * 4;
    if (!fresh) {
      if (span[i] === left && span[i + 1] === right && span[i + 2] === near && span[i + 3] === far) return true;
      this.leave(k);
    }
    if (!(left >= c0 && right < c0 + this.columns && near >= r0 && far < r0 + this.rows)) return false;
    span[i] = left;
    span[i + 1] = right;
    span[i + 2] = near;
    span[i + 3] = far;
    this.eachCell(k, (at) => {
      const list = this.places[at] ?? [];
      let before = list.length;
      while (before && list[before - 1] > k) before--;
      this.places[at] = [...list.slice(0, before), k, ...list.slice(before)];
    });
    return true;
  }
  private leave(k: number) {
    this.eachCell(k, (at) => {
      const list = this.places[at]!.filter((q) => q !== k);
      this.places[at] = list.length ? list : undefined;
    });
  }
  private eachCell(k: number, run: (at: number) => void) {
    const { span, c0, r0, columns } = this;
    for (let c = span[k * 4]; c <= span[k * 4 + 1]; c++)
      for (let r = span[k * 4 + 2]; r <= span[k * 4 + 3]; r++) run((r - r0) * columns + (c - c0));
  }
}
