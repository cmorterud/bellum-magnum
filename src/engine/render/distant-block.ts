// A block of ground as it is seen from far off: the block's own corners, with
// far fewer triangles between them (distant-ground.ts).
import * as pc from "playcanvas";
import { distantTriangles } from "./distant-ground";
import { destroyBuffer } from "./give-back";

export const distantBlockRules = {
  /**
   * Metres from the camera at which a block changes to its distant triangles, for a
   * view 70 degrees high. A soldier's is 50: there it is 48 m, past the shadows' reach.
   */
  from: 32,
  /** And how much nearer it changes back, so that a step to and fro does not. */
  back: 3,
  /** Patches worked out in one go in battle. */
  patches: 2,
};

type Shape = { positions: ArrayLike<number>; indices: ArrayLike<number> };

export class DistantBlock {
  readonly mesh: pc.Mesh;
  private lists = new Map<string, Uint16Array | Uint32Array>();
  /** Fits the block's buffers as they are now. */
  ready = false;
  constructor(private device: pc.GraphicsDevice) {
    this.mesh = new pc.Mesh(device);
  }
  /** A patch has other ground: until make() is through, the block is drawn in full. */
  changed(key: string) {
    this.lists.delete(key);
    this.ready = false;
  }
  /** Works out up to `limit` patches; true once all are in place. */
  make(near: pc.Mesh, parts: ReadonlyMap<string, Shape>, from: (key: string) => number, limit = Infinity) {
    let made = 0,
      count = 0;
    for (const [key, { positions, indices }] of parts) {
      let list = this.lists.get(key);
      if (!list) {
        if (made++ >= limit) return false;
        this.lists.set(key, (list = distantTriangles(positions, indices)));
      }
      count += list.length;
    }
    const format = near.indexBuffer[0]!.format;
    let buffer = this.mesh.indexBuffer[0];
    if (!buffer || buffer.format !== format || buffer.numIndices < count) {
      destroyBuffer(buffer);
      buffer = this.mesh.indexBuffer[0] = new pc.IndexBuffer(this.device, format, count, pc.BUFFER_STATIC);
    }
    const memory = buffer.lock() as ArrayBuffer,
      all = format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(memory) : new Uint16Array(memory);
    let n = 0;
    for (const key of parts.keys()) {
      const first = from(key);
      for (const v of this.lists.get(key)!) all[n++] = v + first;
    }
    buffer.unlock();
    this.mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count, indexed: true };
    this.mesh.vertexBuffer = near.vertexBuffer;
    this.mesh.aabb = near.aabb;
    return (this.ready = true);
  }
  destroy() {
    // The corners are the block's.
    this.mesh.vertexBuffer = null as unknown as pc.VertexBuffer;
    this.mesh.destroy();
  }
}
