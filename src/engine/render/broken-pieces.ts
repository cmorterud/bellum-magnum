// What drawn surfaces share: a tile broken into angular pieces, and how far each
// point of it stands out over what lies round it, which is how light finds it.
const fract = (n: number) => n - Math.floor(n);
const hash = (x: number, y: number, p: number) => fract(Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7) * 43758.5453);

/** What a point belongs to: which piece, how far from its middle and from its edge. */
export interface Piece {
  id: number;
  dx: number;
  dy: number;
  /** 0 in the crack, growing inwards, in cells. */
  edge: number;
}
/** A tile broken into `cells` pieces a side, flat-faced and angular; `squash` lays them down. */
export const pieceTable = (cells: number, seed: number, squash = 1.35) => {
  const down = Math.round(cells * squash),
    table = (a: number, b: number) =>
      Float32Array.from({ length: cells * down }, (_, i) => hash((i % cells) * 1.7 + a + seed, Math.floor(i / cells) * 2.3 + b, 4099)),
    ox = table(0, 0),
    oy = table(39, 17),
    out: Piece = { id: 0, dx: 0, dy: 0, edge: 0 };
  return {
    count: cells * down,
    /** Something of its own for each piece. */
    own: (k: number) => table(k * 7 + 3, k * 13 + 5),
    at(u: number, v: number) {
      const gx = u * cells,
        gy = v * down,
        ix = Math.floor(gx),
        iy = Math.floor(gy);
      let near = 9,
        next = 9;
      for (let cy = iy - 1; cy <= iy + 1; cy++) {
        const row = ((cy + down) % down) * cells;
        for (let cx = ix - 1; cx <= ix + 1; cx++) {
          const i = row + ((cx + cells) % cells),
            dx = gx - cx - ox[i],
            dy = gy - cy - oy[i],
            d = dx * dx + dy * dy;
          if (d < near) {
            next = near;
            near = d;
            out.id = i;
            out.dx = dx;
            out.dy = dy;
          } else if (d < next) next = d;
        }
      }
      out.edge = Math.sqrt(next) - Math.sqrt(near);
      return out;
    },
  };
};

/** Each height less the mean of those within `reach`, on a tile whose edges meet. */
export function above(heights: Float32Array, size: number, reach: number) {
  const pass = (from: Float32Array, step: number, line: number) => {
    const to = new Float32Array(from.length),
      n = reach * 2 + 1;
    for (let l = 0; l < size; l++) {
      const o = l * line;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[o + ((k + size) % size) * step];
      for (let k = 0; k < size; k++) {
        to[o + k * step] = sum / n;
        sum += from[o + ((k + reach + 1) % size) * step] - from[o + ((k - reach + size) % size) * step];
      }
    }
    return to;
  };
  const mean = pass(pass(heights, 1, size), size, 1);
  for (let i = 0; i < mean.length; i++) mean[i] = heights[i] - mean[i];
  return mean;
}
