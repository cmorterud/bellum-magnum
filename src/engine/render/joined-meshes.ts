import * as pc from "playcanvas";
import { share } from "./buffer-pages";

type Shape = {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  colors: ArrayLike<number>;
  indices: ArrayLike<number>;
};

/**
 * Meshes of one material that keep their own box and triangles but lie side by
 * side in one pair of buffers, so that draw-runs.ts sends those in view as one
 * draw. A mesh's corners may move; how many it has may not. They are destroyed
 * together.
 */
export class JoinedMeshes {
  readonly meshes: pc.Mesh[] = [];
  private from: number[] = [];

  constructor(device: pc.GraphicsDevice, shapes: readonly Shape[]) {
    if (!shapes.length) return;
    const whole = new pc.Mesh(device),
      all = (stream: "positions" | "normals" | "colors") => join(shapes.map((shape) => shape[stream]));
    whole.setPositions(all("positions"));
    whole.setNormals(all("normals"));
    whole.setColors(all("colors"));
    whole.update(pc.PRIMITIVE_TRIANGLES);
    share(whole.vertexBuffer);
    // Long indices whatever the size: draw-runs.ts counts in those.
    const list = new Uint32Array(shapes.reduce((sum, { indices }) => sum + indices.length, 0));
    let corner = 0,
      at = 0;
    const stretches = shapes.map(({ positions, indices }) => {
      const base = at;
      for (let i = 0; i < indices.length; i++) list[at++] = indices[i] + corner;
      this.from.push(corner);
      corner += positions.length / 3;
      return { base, count: indices.length };
    });
    const buffer = new pc.IndexBuffer(device, pc.INDEXFORMAT_UINT32, list.length, pc.BUFFER_STATIC, list.buffer);
    this.meshes = stretches.map(({ base, count }, i) => {
      const mesh = new pc.Mesh(device);
      mesh.vertexBuffer = whole.vertexBuffer;
      mesh.indexBuffer[0] = buffer;
      mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base, baseVertex: 0, count, indexed: true };
      surround(mesh, shapes[i].positions);
      return mesh;
    });
  }

  /** Writes where the corners of one mesh are now, and sends only those. */
  move(index: number, { positions, normals }: Pick<Shape, "positions" | "normals">) {
    const mesh = this.meshes[index],
      buffer = mesh.vertexBuffer,
      memory = buffer.lock() as ArrayBuffer;
    for (const { name, offset, stride } of buffer.format.elements) {
      const stream = name === pc.SEMANTIC_POSITION ? positions : name === pc.SEMANTIC_NORMAL ? normals : undefined;
      if (!stream) continue;
      const at = offset + this.from[index] * stride;
      new Float32Array(memory, at, stream.length).set(stream);
      buffer.unlock(at, stream.length * 4);
    }
    surround(mesh, positions);
  }
}

function join(lists: ArrayLike<number>[]) {
  const all = new Float32Array(lists.reduce((sum, list) => sum + list.length, 0));
  let at = 0;
  for (const list of lists) {
    all.set(list, at);
    at += list.length;
  }
  return all;
}

function surround(mesh: pc.Mesh, positions: ArrayLike<number>) {
  const box = new pc.BoundingBox();
  box.compute(positions as number[]);
  mesh.aabb = box;
}
