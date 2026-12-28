/**
 * The same shape with fewer triangles, for a thing far off: corners closer
 * together than `cell` metres meet in one place, and the triangles this
 * leaves without a face go. A corner moves less than a cell and keeps its
 * colour, normal and place in the texture.
 */
export function coarseShape(positions: readonly number[], indices: readonly number[], cell: number) {
  const places = new Map<number, { x: number; y: number; z: number; n: number }>(),
    at: { x: number; y: number; z: number; n: number }[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2],
      // One number for the cell: a shape is no more than some thousand cells across.
      key = Math.round(x / cell) + Math.round(y / cell) * 4096 + Math.round(z / cell) * 16777216;
    let place = places.get(key);
    if (!place) places.set(key, (place = { x: 0, y: 0, z: 0, n: 0 }));
    place.x += x;
    place.y += y;
    place.z += z;
    place.n++;
    at.push(place);
  }
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (at[a] !== at[b] && at[b] !== at[c] && at[a] !== at[c]) kept.push(a, b, c);
  }
  // Only the corners still in use, in the order they had.
  const now = new Int32Array(at.length).fill(-1),
    used: number[] = [],
    moved: number[] = [];
  for (const corner of kept) now[corner] = 0;
  for (let corner = 0; corner < at.length; corner++) {
    if (now[corner] < 0) continue;
    const { x, y, z, n } = at[corner];
    now[corner] = used.push(corner) - 1;
    moved.push(x / n, y / n, z / n);
  }
  return {
    /** Which corners of the old shape these are. */
    corners: used,
    positions: moved,
    indices: kept.map((corner) => now[corner]),
  };
}
