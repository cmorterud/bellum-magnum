// The dice and the smooth noise that drawn pictures are made with. A picture
// asks for some ten million of them, so they are thrown once, into a table.
const size = 1 << 16;
const thrown = new Float32Array(size);
for (let i = 0; i < size; i++) {
  let h = Math.imul(i + 1, 374761393);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  thrown[i] = ((h ^ (h >>> 15)) >>> 8) / 16777216;
}

/** A number from 0 up to 1 of a whole-numbered cell's own; another for each seed. */
export const cell = (x: number, y: number, seed = 0) => thrown[(x + Math.imul(y, 4099) + Math.imul(seed, 21179)) & (size - 1)];

/** Smooth noise from 0 to 1 that passes through its cells' own numbers. */
export function cellNoise(x: number, y: number, seed = 0) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    fx = a * a * (3 - 2 * a),
    fy = b * b * (3 - 2 * b),
    o = i + Math.imul(j, 4099) + Math.imul(seed, 21179),
    p = thrown[o & (size - 1)],
    q = thrown[(o + 4099) & (size - 1)],
    top = p + (thrown[(o + 1) & (size - 1)] - p) * fx;
  return top + (q + (thrown[(o + 4100) & (size - 1)] - q) * fx - top) * fy;
}
