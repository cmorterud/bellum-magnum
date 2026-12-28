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
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]],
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
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (at[a] !== at[b] && at[b] !== at[c] && at[a] !== at[c]) kept.push(a, b, c);
  }
  // Only the corners still in use, in the order they had.
  const used = [...new Set(kept)].sort((a, b) => a - b),
    now = new Map(used.map((corner, i) => [corner, i]));
  return {
    /** Which corners of the old shape these are. */
    corners: used,
    positions: used.flatMap((corner) => [at[corner].x / at[corner].n, at[corner].y / at[corner].n, at[corner].z / at[corner].n]),
    indices: kept.map((corner) => now.get(corner)!),
  };
}
