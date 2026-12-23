import * as pc from "playcanvas";
import { share } from "./buffer-pages";

// A mesh that goes all round the map is in view wherever the camera looks, so
// every one of its triangles is worked out for every picture: Verdun's 2,168
// distant trees are 259,000 of them. Here its triangles are put in the order of
// the square they stand in, and each square becomes a mesh of its own, a
// stretch of the same buffers. The engine leaves out the squares out of view
// and draw-runs.ts sends the rest as one draw, so the picture stays the same.

export const meshCellRules = {
  // Metres. Smaller squares fit the view closer, but each is looked at every frame.
  size: 64,
};

export type CellStretch = { from: number; count: number; min: [number, number, number]; max: [number, number, number] };

/** The same triangles (or lines, `corners` 2) ordered by the square their middle lies in. */
export function cellOrder(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  corners = 3,
  size = meshCellRules.size,
): { indices: Uint32Array; cells: CellStretch[] } {
  const squares = new Map<number, number[]>();
  for (let i = 0; i < indices.length; i += corners) {
    let x = 0,
      z = 0;
    for (let k = 0; k < corners; k++) {
      x += positions[indices[i + k] * 3];
      z += positions[indices[i + k] * 3 + 2];
    }
    const key = Math.floor(x / corners / size) * 65536 + Math.floor(z / corners / size),
      square = squares.get(key);
    if (square) square.push(i);
    else squares.set(key, [i]);
  }
  const ordered = new Uint32Array(indices.length),
    cells: CellStretch[] = [];
  let at = 0;
  for (const square of squares.values()) {
    const cell: CellStretch = {
      from: at,
      count: square.length * corners,
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    };
    for (const i of square)
      for (let k = 0; k < corners; k++) {
        const corner = (ordered[at++] = indices[i + k]);
        for (let axis = 0; axis < 3; axis++) {
          const v = positions[corner * 3 + axis];
          if (v < cell.min[axis]) cell.min[axis] = v;
          if (v > cell.max[axis]) cell.max[axis] = v;
        }
      }
    cells.push(cell);
  }
  return { indices: ordered, cells };
}

/**
 * One mesh a square. `whole` has its corners uploaded and no indices, and is
 * not to be used again: its buffer belongs to the squares, which are destroyed
 * together.
 */
export function meshCells(
  whole: pc.Mesh,
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  corners: 2 | 3 = 3,
  size = meshCellRules.size,
): pc.Mesh[] {
  const device = whole.vertexBuffer.device,
    { indices: ordered, cells } = cellOrder(positions, indices, corners, size),
    // Long indices whatever the size: draw-runs.ts counts in those.
    list = new pc.IndexBuffer(device, pc.INDEXFORMAT_UINT32, ordered.length, pc.BUFFER_STATIC, ordered.buffer as ArrayBuffer);
  share(whole.vertexBuffer);
  return cells.map(({ from, count, min, max }) => {
    const mesh = new pc.Mesh(device),
      box = new pc.BoundingBox();
    mesh.vertexBuffer = whole.vertexBuffer;
    mesh.indexBuffer[0] = list;
    mesh.primitive[0] = {
      type: corners === 2 ? pc.PRIMITIVE_LINES : pc.PRIMITIVE_TRIANGLES,
      base: from,
      baseVertex: 0,
      count,
      indexed: true,
    };
    box.setMinMax(new pc.Vec3(...min), new pc.Vec3(...max));
    mesh.aabb = box;
    return mesh;
  });
}
