import * as pc from "playcanvas";
import { drawIndices, indicesOf } from "./kept-batches";

type Stream = "positions" | "normals" | "colors" | "indices";
type Shape = { [name in Stream]: ArrayLike<number> };

/**
 * Many small pieces drawn as one mesh, which only ever lose some. A piece's
 * corners are made once: losing it takes its triangles out of the list. (The
 * duckboard tracks of Ypres were all shaped again after every shell that broke
 * a board: 25 to 35 ms in the frame it landed in.)
 */
export class KeptPieces<T> {
  readonly mesh: pc.Mesh;
  private pieces: { piece: T; count: number }[] = [];
  constructor(device: pc.GraphicsDevice, pieces: readonly T[], shape: (piece: T) => Shape) {
    const all: { [name in Stream]: number[] } = { positions: [], normals: [], colors: [], indices: [] };
    for (const piece of pieces) {
      const made = shape(piece),
        first = all.positions.length / 3;
      for (let i = 0; i < made.positions.length; i++) all.positions.push(made.positions[i]);
      for (let i = 0; i < made.normals.length; i++) all.normals.push(made.normals[i]);
      for (let i = 0; i < made.colors.length; i++) all.colors.push(made.colors[i]);
      for (let i = 0; i < made.indices.length; i++) all.indices.push(first + made.indices[i]);
      this.pieces.push({ piece, count: made.indices.length });
    }
    this.mesh = new pc.Mesh(device);
    this.mesh.setPositions(all.positions);
    this.mesh.setNormals(all.normals);
    this.mesh.setColors(all.colors);
    this.mesh.setIndices(all.indices);
    this.mesh.update(pc.PRIMITIVE_TRIANGLES);
  }

  get size() {
    return this.pieces.length;
  }

  /** Drops every piece that fails the test. */
  keep(test: (piece: T) => boolean) {
    const stay = this.pieces.filter(({ piece }) => test(piece));
    if (stay.length === this.pieces.length) return;
    const list = indicesOf(this.mesh)!,
      kept = new Set(stay);
    let from = 0,
      to = 0;
    for (const part of this.pieces) {
      if (kept.has(part)) {
        if (from !== to) list.copyWithin(to, from, from + part.count);
        to += part.count;
      }
      from += part.count;
    }
    this.pieces = stay;
    drawIndices(this.mesh, list, to);
  }
}
