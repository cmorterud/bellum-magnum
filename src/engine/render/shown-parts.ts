import * as pc from "playcanvas";

// A dynamic batch draws every part it was built from, hidden ones too: a
// soldier shown as a far stand-in is only collapsed to nothing, and the GPU
// still worked out every vertex of his model, in the view and in each shadow
// cascade, before finding that no triangle covered a pixel. On Verdun with 100
// soldiers that was most of the 3.5 million triangles their batches drew in a
// frame (Cody's M3, 2026-12-22).
//
// So such a batch draws from a shorter list of triangles: those of the owners
// (a soldier's top entity) that are shown. The picture is the same, as what is
// left out covers nothing. An owner is hidden while its own scale is zero.
//
// The list changes only when an owner appears or disappears. One that appears
// is added at the end at once. One that disappears may stay, drawing nothing as
// before, until enough of the list is stale to write it again. A new batch
// starts with everyone in its list.

export const shownPartsRules = {
  // Share of a list that may belong to hidden owners before it is rewritten.
  stale: 0.25,
  // Lists rewritten a frame for that reason.
  rewrites: 2,
  // Room to grow in a new list, as a share of what is shown.
  spare: 0.5,
};

type Indices = Uint16Array | Uint32Array;
export type PartsBatch = {
  dynamic: boolean;
  batchGroupId: number;
  origMeshInstances: pc.MeshInstance[];
  meshInstance: pc.MeshInstance | null;
};
type Batcher = {
  _batchList: PartsBatch[];
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): PartsBatch | null;
  updateAll(): void;
};

// One owner's stretches of a batch's own triangle list, and the parts they are made of.
type Owned = { owner: pc.GraphNode; part: pc.MeshInstance; from: number[]; to: number[]; count: number; listed: boolean; parts: Placed[] };
export type Placed = { part: pc.MeshInstance; from: number; to: number };

export const isShown = (owner: pc.GraphNode) => {
  const s = owner.getLocalScale();
  return s.x !== 0 || s.y !== 0 || s.z !== 0;
};

export class ShownList {
  // The shorter list. Until it is first needed the batch draws from its own,
  // which has everyone: new batches would else all write theirs in one frame.
  private buffer?: pc.IndexBuffer;
  private used: number;
  private constructor(
    private mesh: pc.Mesh,
    // Every part's triangles, as the batcher wrote them.
    readonly all: Indices,
    readonly owned: Owned[],
  ) {
    this.used = all.length;
  }
  // Undefined where the batch's parts can't be told apart in its triangle list.
  static of(batch: PartsBatch, ownerOf: (part: pc.MeshInstance) => pc.GraphNode | undefined) {
    const mesh = batch.meshInstance?.mesh,
      whole = mesh?.indexBuffer?.[0];
    if (!mesh || !whole) return undefined;
    const owned = new Map<pc.GraphNode, Owned>();
    let at = 0;
    for (const part of batch.origMeshInstances) {
      // The batcher leaves these out.
      if (!part.visible) continue;
      const primitive = part.mesh?.primitive[0],
        owner = ownerOf(part);
      if (!primitive?.indexed || !owner) return undefined;
      const to = at + primitive.count,
        o = owned.get(owner) ?? { owner, part, from: [], to: [], count: 0, listed: true, parts: [] };
      if (o.to.at(-1) === at) o.to[o.to.length - 1] = to;
      else {
        o.from.push(at);
        o.to.push(to);
      }
      o.parts.push({ part, from: at, to });
      o.count += primitive.count;
      owned.set(owner, o);
      at = to;
    }
    if (at !== mesh.primitive[0].count) return undefined;
    const storage = whole.lock() as ArrayBuffer | Indices,
      wide = whole.getFormat() === pc.INDEXFORMAT_UINT32,
      all = ArrayBuffer.isView(storage) ? storage : wide ? new Uint32Array(storage) : new Uint16Array(storage);
    return new ShownList(mesh, all, [...owned.values()]);
  }
  // Adds the owners that have appeared. Returns how much of the list is stale.
  add() {
    let stale = 0,
      fresh = 0;
    for (const o of this.owned) {
      const shown = isShown(o.owner);
      if (o.listed && !shown) stale += o.count;
      else if (!o.listed && shown) fresh += o.count;
    }
    if (fresh && this.used + fresh > this.buffer!.getNumIndices()) {
      this.rewrite();
      return 0;
    }
    if (fresh) {
      const from = this.used;
      for (const o of this.owned) if (!o.listed && isShown(o.owner)) this.copy(o);
      this.upload(from);
    }
    return this.used ? stale / this.used : 0;
  }
  // Writes the list again with only the owners shown now.
  rewrite() {
    let shown = 0;
    for (const o of this.owned) {
      o.listed = false;
      if (isShown(o.owner)) shown += o.count;
    }
    const renewed = !this.buffer || shown > this.buffer.getNumIndices();
    if (renewed) {
      const old = this.mesh.indexBuffer[0] as pc.IndexBuffer,
        // Whole pairs, so any stretch of 16-bit numbers can be sent in fours of bytes.
        room = Math.min(this.all.length, Math.ceil(shown * (1 + shownPartsRules.spare))),
        size = Math.max(2, room + (room % 2));
      this.buffer = new pc.IndexBuffer(old.device, old.getFormat(), size, pc.BUFFER_DYNAMIC);
      this.mesh.indexBuffer[0] = this.buffer;
      old.destroy();
    }
    this.used = 0;
    for (const o of this.owned) if (isShown(o.owner)) this.copy(o);
    this.upload(0, renewed);
  }
  private get list(): Indices {
    const storage = this.buffer!.lock() as ArrayBuffer;
    return this.all instanceof Uint32Array ? new Uint32Array(storage) : new Uint16Array(storage);
  }
  private copy(o: Owned) {
    const list = this.list;
    for (let i = 0; i < o.from.length; i++) {
      list.set(this.all.subarray(o.from[i], o.to[i]), this.used);
      this.used += o.to[i] - o.from[i];
    }
    o.listed = true;
  }
  private upload(from: number, whole = false) {
    this.mesh.primitive[0].count = this.used;
    // A new buffer is sent whole: WebGPU can't draw even nothing from one it was never given.
    if (whole) return this.buffer!.unlock();
    if (this.used === from) return;
    const size = this.all.BYTES_PER_ELEMENT,
      start = (from * size) & ~3,
      end = (this.used * size + 3) & ~3;
    this.buffer!.unlock(start, end - start);
  }
}

// Lets the dynamic batches of these groups draw only what is shown. Returns the
// list of each batch that could have one.
export function installShownParts(app: pc.AppBase, groups: number[]) {
  const batcher = app.batcher as unknown as Batcher,
    lists = new WeakMap<PartsBatch, ShownList>(),
    { create, updateAll } = batcher;
  // The entity right under the scene's root.
  const ownerOf = (part: pc.MeshInstance) => {
    let node: pc.GraphNode | null = part.node;
    while (node?.parent && node.parent !== app.root) node = node.parent;
    return node?.parent ? node : undefined;
  };
  batcher.create = function (instances, dynamic, groupId) {
    const batch = create.call(this, instances, dynamic, groupId);
    if (batch && dynamic && groups.includes(groupId)) {
      const list = ShownList.of(batch, ownerOf);
      if (list) {
        lists.set(batch, list);
        // A list with nobody in it is no draw at all.
        const drawn = batch.meshInstance!;
        drawn.isVisibleFunc = (camera: pc.Camera) =>
          drawn.mesh!.primitive[0].count > 0 &&
          (camera.frustum as pc.Frustum & { containsAabb(b: pc.BoundingBox): boolean }).containsAabb(drawn.aabb);
      }
    }
    return batch;
  };
  // Right before the frame is drawn, once everything is in its place.
  batcher.updateAll = function () {
    updateAll.call(this);
    let rewrites = 0;
    for (const batch of this._batchList) {
      const list = lists.get(batch);
      if (list && list.add() > shownPartsRules.stale && rewrites++ < shownPartsRules.rewrites) list.rewrite();
    }
  };
  return lists;
}
