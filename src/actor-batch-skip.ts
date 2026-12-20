import type * as pc from "playcanvas";

// Every soldier's jointed model lives in a few dynamic batches that span the
// field (src/rendering.ts actorBatches/weaponBatches). A soldier drawn as a
// distant stand-in (src/soldier-standins.ts) or riding inside a tank has its
// model hidden by a zero scale, but the batch still draws all of its
// triangles: on Spring Offensive some 1 M triangles in the view and again in
// each near shadow cascade, most of them soldiers nobody can see.
//
// Regenerating a batch without them costs a 100-200 ms frame, so instead each
// hidden soldier's run of indices in the batch is overwritten with one
// repeated vertex: every triangle is degenerate, the GPU drops it before
// rasterising, and the vertex shader runs once for the run instead of once a
// vertex. Only that soldier's run is uploaded (a partial index-buffer write),
// and it is written back as it was when the soldier is drawn again.

interface Batch {
  batchGroupId: number;
  dynamic: boolean;
  meshInstance: pc.MeshInstance | null;
  origMeshInstances: pc.MeshInstance[];
}
type Indices = Uint16Array | Uint32Array;
interface Run {
  owner: number;
  start: number;
  count: number;
}
interface Entry {
  mesh: pc.Mesh;
  full: Indices;
  runs: Run[];
  // Per run: whether it is currently written degenerate.
  skipped: Uint8Array;
}

type IndexBufferLike = {
  storage: ArrayBuffer;
  format: number;
  numIndices: number;
  lock(): ArrayBuffer;
  unlock(byteOffset?: number, byteLength?: number): void;
};

export class ActorBatchSkip {
  private entries = new Map<object, Entry | null>();
  stats = { batches: 0, runs: 0, skipped: 0, writes: 0 };
  constructor(private device?: { unbindVertexArray?: () => void }) {}

  // `ownerOf` names the soldier a batched part belongs to (or -1);
  // `hidden` says whether that soldier's model is hidden this frame.
  update(
    batches: readonly Batch[],
    isActor: (group: number) => boolean,
    ownerOf: (node: pc.GraphNode) => number,
    hidden: (owner: number) => boolean,
  ) {
    const live = new Set<object>();
    let runs = 0,
      skipped = 0;
    for (const batch of batches) {
      const mi = batch.meshInstance;
      if (!batch.dynamic || !mi?.mesh || !isActor(batch.batchGroupId)) continue;
      live.add(batch);
      let entry = this.entries.get(batch);
      if (entry === undefined || (entry && entry.mesh !== mi.mesh)) {
        entry = this.build(batch, ownerOf);
        this.entries.set(batch, entry);
      }
      if (!entry) continue;
      runs += entry.runs.length;
      const ib = entry.mesh.indexBuffer[0] as unknown as IndexBufferLike;
      let view: Indices | undefined;
      let low = Infinity,
        high = -Infinity;
      for (let i = 0; i < entry.runs.length; i++) {
        const run = entry.runs[i];
        const skip = run.owner >= 0 && hidden(run.owner) ? 1 : 0;
        if (skip) skipped++;
        if (skip === entry.skipped[i]) continue;
        entry.skipped[i] = skip;
        view ??= (entry.full instanceof Uint32Array ? new Uint32Array(ib.lock()) : new Uint16Array(ib.lock())) as Indices;
        if (skip) view.fill(entry.full[run.start], run.start, run.start + run.count);
        else view.set(entry.full.subarray(run.start, run.start + run.count), run.start);
        low = Math.min(low, run.start);
        high = Math.max(high, run.start + run.count);
      }
      if (view) {
        // One upload of the changed span, on 4-byte bounds.
        const bytes = entry.full.BYTES_PER_ELEMENT;
        const from = Math.floor((low * bytes) / 4) * 4,
          to = Math.min(view.byteLength, Math.ceil((high * bytes) / 4) * 4);
        this.device?.unbindVertexArray?.();
        ib.unlock(from, to - from);
        this.stats.writes++;
      }
    }
    for (const key of [...this.entries.keys()]) if (!live.has(key)) this.entries.delete(key);
    this.stats.batches = live.size;
    this.stats.runs = runs;
    this.stats.skipped = skipped;
  }

  // The batch's index runs, one per part in the order the batcher wrote them
  // (it skips parts that were invisible when it built the batch). Any doubt
  // (a part that is not indexed triangles, counts that do not add up) leaves
  // the batch alone.
  private build(batch: Batch, ownerOf: (node: pc.GraphNode) => number): Entry | null {
    const mesh = batch.meshInstance!.mesh!;
    const ib = mesh.indexBuffer?.[0] as unknown as IndexBufferLike | undefined;
    const primitive = mesh.primitive?.[0];
    if (!ib?.storage || !primitive || primitive.base !== 0) return null;
    const wide = ib.format === 2; // INDEXFORMAT_UINT32
    const full = (wide ? new Uint32Array(ib.storage, 0, ib.numIndices) : new Uint16Array(ib.storage, 0, ib.numIndices)).slice() as Indices;
    const runs: Run[] = [];
    let at = 0;
    for (const part of batch.origMeshInstances) {
      if (!part.visible) continue;
      const p = part.mesh?.primitive?.[0];
      if (!p?.indexed || p.type !== 4 /* PRIMITIVE_TRIANGLES */) return null;
      const owner = part.node ? ownerOf(part.node) : -1;
      const last = runs[runs.length - 1];
      // A soldier's parts sit side by side in the batch: one run each.
      if (last && last.owner === owner) last.count += p.count;
      else runs.push({ owner, start: at, count: p.count });
      at += p.count;
    }
    if (at !== primitive.count || at > full.length) return null;
    return { mesh, full, runs, skipped: new Uint8Array(runs.length) };
  }
}
