import { finish, type Work } from "./engine/sliced-work";
import { addBoxes, emptyBoxMesh, packedBoxes } from "./backdrop";
import {
  footingPatches,
  placeSettled,
  propFooting,
  settleProp,
  type Footing,
  type Ground,
  type PropItem,
  type Settle,
} from "./prop-settle";

// Loose props drawn as merged meshes in square chunks, so a crater re-settles
// and re-uploads only the chunk it touched (a few hundred boxes), not every
// prop on the map. The renderer owns the GPU side: it makes one mesh per chunk
// from `chunks` and re-uploads the chunks settle() returns.

export const propChunkSize = 64;

type Placed = { footing: Footing; start: number; count: number; state: Settle["kind"] };
export type PropChunk = {
  key: string;
  // As built, and as drawn now.
  base: { positions: Float32Array; normals: Float32Array };
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  props: Placed[];
};

export class PropFollow {
  readonly chunks: PropChunk[] = [];
  private byPatch = new Map<string, { chunk: number; prop: number }[]>();
  private dirty = new Set<string>();
  constructor(items: PropItem[], ground: Ground, patchSize: number, chunkSize = propChunkSize) {
    finish(this.add(items, ground, patchSize, chunkSize));
  }
  /** The same with the page live meanwhile. */
  static *laid(items: PropItem[], ground: Ground, patchSize: number): Work<PropFollow> {
    const follow = new PropFollow([], ground, patchSize);
    yield* follow.add(items, ground, patchSize, propChunkSize);
    return follow;
  }
  private *add(items: PropItem[], ground: Ground, patchSize: number, chunkSize: number): Work {
    const groups = new Map<string, PropItem[]>();
    for (const item of items) {
      if (!item.boxes.length) continue;
      const b = item.boxes[0],
        key = `${Math.floor(b.x / chunkSize)},${Math.floor(b.z / chunkSize)}`;
      const list = groups.get(key);
      if (list) list.push(item);
      else groups.set(key, [item]);
    }
    for (const [key, list] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
      yield "props";
      const boxes = emptyBoxMesh();
      const props: Placed[] = [];
      let start = 0;
      for (const item of list) {
        const count = addBoxes(boxes, item.boxes) - start;
        props.push({ footing: propFooting(item, ground), start, count, state: "still" });
        start += count;
      }
      const mesh = packedBoxes(boxes),
        chunk = this.chunks.length;
      this.chunks.push({
        key,
        base: { positions: mesh.positions.slice(), normals: mesh.normals.slice() },
        positions: mesh.positions,
        normals: mesh.normals,
        colors: mesh.colors,
        indices: mesh.indices,
        props,
      });
      props.forEach((p, prop) => {
        for (const patch of footingPatches(p.footing, patchSize)) {
          const list = this.byPatch.get(patch);
          if (list) list.push({ chunk, prop });
          else this.byPatch.set(patch, [{ chunk, prop }]);
        }
      });
    }
  }
  // Terrain patches whose ground changed (keys "px,pz").
  invalidate(patches: Iterable<string>) {
    for (const key of patches) if (this.byPatch.has(key)) this.dirty.add(key);
  }
  get pending() {
    return this.dirty.size > 0;
  }
  // Settles every prop on a changed patch; returns the chunks whose vertices moved.
  settle(ground: Ground) {
    const touched = new Set<number>();
    const seen = new Set<string>();
    for (const key of this.dirty)
      for (const { chunk, prop } of this.byPatch.get(key) ?? []) {
        const id = `${chunk}:${prop}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const c = this.chunks[chunk],
          p = c.props[prop];
        // Gone stays gone: the ground coming back (a slumped bank) doesn't return it.
        if (p.state === "gone") continue;
        const s = settleProp(p.footing, ground);
        if (s.kind === "still" && p.state === "still") continue;
        p.state = s.kind;
        placeSettled(s, c.base, c, p.start, p.count);
        touched.add(chunk);
      }
    this.dirty.clear();
    return [...touched];
  }
  stats() {
    const props = this.chunks.flatMap((c) => c.props);
    return {
      chunks: this.chunks.length,
      props: props.length,
      moved: props.filter((p) => p.state === "moved").length,
      gone: props.filter((p) => p.state === "gone").length,
    };
  }
}
