import type * as pc from "playcanvas";
import { cornersOf } from "./buffer-pages";
import { type Element, numbersOf, pack, packable } from "./packed-corners";

// When one piece of scenery changes, the batcher makes every batch of its 32 m
// cell again, vertex by vertex. In shelled battles 60% of that time went into
// batches that came out as they were, and 93% of the vertices of the others
// were already there (measured on Spring Offensive, 2026-12-22). A wall coming
// down froze the game for 0.1 to 0.25 s.
//
// So a static batch whose parts have not changed is kept, and one that has only
// lost parts gives up their triangles and stays. Parts that are new, rubble
// most often, go into a batch of their own next to it: a cell's batch can hold
// 200,000 vertices, and making it again for a few hundred new ones took 30 to
// 50 ms. That small batch takes in the others not much larger than itself, so a
// cell shelled all battle long has a few batches of a material, not dozens. The
// vertices of lost parts stay in a batch's buffer for as long as it does.

type Internals = {
  scene: pc.Scene;
  _batchList: pc.Batch[];
  _batchGroups: { [id: number]: { layers: number[]; maxAabbSize: number } };
  prepare(instances: pc.MeshInstance[], dynamic: boolean, maxAabbSize?: number): pc.MeshInstance[][];
  generate(groupIds?: number[]): void;
  destroyBatch(batch: pc.Batch): void;
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): pc.Batch | null;
};
type Part = { index: number; mesh: pc.Mesh; material: pc.Material; look: number[]; from: number; to: number; corner: number };
type Record = { batch: pc.Batch; parts: Map<pc.MeshInstance, Part>; places: Float32Array };
/** A batch may have something of its own to do when it loses parts (cascade-merge.ts). */
export type TrimmedBatch = pc.Batch & { trimmed?(kept: ReadonlySet<pc.MeshInstance>): void };

// New parts take in a batch with fewer than this many times their vertices.
export const keptBatchRules = { takeIn: 4 };

const verticesOf = (parts: pc.MeshInstance[]) => parts.reduce((n, mi) => n + mi.mesh!.vertexBuffer!.numVertices, 0);
const lookOf = (mi: pc.MeshInstance) => {
  const own = mi as unknown as { _shaderDefs: number; layer: number };
  return [own._shaderDefs, own.layer, mi.drawOrder, mi.shadowCascadeMask, mi.castShadow ? 1 : 0];
};
const plain = (mi: pc.MeshInstance) => !mi.stencilFront && !mi.stencilBack && !(mi.parameters as unknown as Map<string, unknown>).size;

/** A mesh's triangle list, as the batcher keeps it on the page: from its first triangle on. */
export function indicesOf(mesh: pc.Mesh): Uint16Array | Uint32Array | undefined {
  const buffer = mesh.indexBuffer?.[0];
  if (!buffer) return undefined;
  const storage = buffer.lock() as ArrayBuffer | Uint16Array | Uint32Array,
    // 2 is INDEXFORMAT_UINT32.
    list = ArrayBuffer.isView(storage) ? storage : buffer.getFormat() === 2 ? new Uint32Array(storage) : new Uint16Array(storage);
  return list.subarray(mesh.primitive[0].base);
}
/** Sends the first `count` indices of a mesh's list and draws only those. */
export function drawIndices(mesh: pc.Mesh, list: Uint16Array | Uint32Array, count: number) {
  const { base } = mesh.primitive[0],
    size = list.BYTES_PER_ELEMENT;
  mesh.primitive[0].count = count;
  // Whole fours of bytes.
  if (count) mesh.indexBuffer[0].unlock(base * size, Math.min(list.byteLength, (count * size + 3) & ~3));
}

function recordOf(batch: pc.Batch, shown: pc.MeshInstance[]): Record | undefined {
  const mesh = batch.meshInstance?.mesh;
  if (!mesh || !plain(shown[0])) return undefined;
  const parts = new Map<pc.MeshInstance, Part>(),
    places = new Float32Array(shown.length * 16);
  let at = 0,
    corner = 0;
  for (const [index, mi] of shown.entries()) {
    const primitive = mi.mesh?.primitive[0];
    if (!primitive?.indexed || !mi.material) return undefined;
    parts.set(mi, { index, mesh: mi.mesh!, material: mi.material, look: lookOf(mi), from: at, to: at + primitive.count, corner });
    places.set(mi.node.getWorldTransform().data, index * 16);
    at += primitive.count;
    corner += mi.mesh!.vertexBuffer.numVertices;
  }
  // As the batcher laid it out: each part's triangles after the last's.
  return at === mesh.primitive[0].count && parts.size === shown.length ? { batch, parts, places } : undefined;
}
// Whether a part is still what its triangles in the batch were made from.
function same({ parts, places }: Record, mi: pc.MeshInstance) {
  const part = parts.get(mi);
  if (!part || part.mesh !== mi.mesh || part.material !== mi.material) return false;
  const look = lookOf(mi),
    place = mi.node.getWorldTransform().data,
    first = part.index * 16;
  for (let i = 0; i < look.length; i++) if (look[i] !== part.look[i]) return false;
  for (let i = 0; i < 16; i++) if (place[i] !== places[first + i]) return false;
  return true;
}
function trim({ batch, parts }: Record, shown: pc.MeshInstance[]) {
  const mesh = batch.meshInstance!.mesh!,
    list = indicesOf(mesh)!,
    kept = new Set(shown);
  let at = 0;
  // In the batch's own order, so parts only ever move towards the start.
  for (const [mi, part] of parts) {
    if (!kept.has(mi)) {
      parts.delete(mi);
      continue;
    }
    const count = part.to - part.from;
    if (part.from !== at) list.copyWithin(at, part.from, part.to);
    part.from = at;
    part.to = at += count;
  }
  drawIndices(mesh, list, at);
  (batch as TrimmedBatch).trimmed?.(kept);
}

const colours = (buffer: pc.VertexBuffer) => (buffer.format.elements as unknown as Element[]).find((e) => e.name === "COLOR");
// Copies a part's vertex colours to where its corners lie in the batch's buffer.
function recolour({ batch, parts }: Record, mi: pc.MeshInstance) {
  const own = mi.mesh!.vertexBuffer,
    mesh = batch.meshInstance!.mesh!,
    from = colours(own),
    to = colours(mesh.vertexBuffer);
  if (!from || !to || from.stride !== from.size || to.stride !== to.size) return false;
  const bytes = own.numVertices * to.size,
    at = to.offset + (cornersOf(mesh).from + parts.get(mi)!.corner) * to.size,
    memory = mesh.vertexBuffer.lock() as ArrayBuffer;
  if (from.dataType === to.dataType && from.size === to.size)
    new Uint8Array(memory).set(new Uint8Array(own.lock() as ArrayBuffer, from.offset, bytes), at);
  else {
    // 6 is TYPE_FLOAT32, 1 TYPE_UINT8.
    if (from.dataType !== 6 || to.dataType !== 1) return false;
    const numbers = numbersOf(own, from);
    if (!packable(from.name, numbers)) return false;
    pack(from.name, numbers, from.numComponents, memory, at);
  }
  mesh.vertexBuffer.unlock(at, bytes);
  return true;
}

/** Install last: a batch is kept with whatever the other installers added to it. */
export function installKeptBatches(batcher: pc.BatchManager) {
  const internals = batcher as unknown as Internals,
    { generate, destroyBatch, create } = internals,
    records = new WeakMap<pc.Batch, Record>(),
    owners = new WeakMap<pc.MeshInstance, pc.Batch>(),
    stats = {
      kept: 0,
      trimmed: 0,
      made: 0,
      /** A part whose mesh has new vertex colours and nothing else new: true once its batch shows them. */
      repaint(mi: pc.MeshInstance) {
        const batch = owners.get(mi),
          record = batch?.meshInstance ? records.get(batch) : undefined;
        return !!record?.parts.has(mi) && same(record, mi) && recolour(record, mi);
      },
    };
  // Batches the generate under way would have thrown away.
  let held: Set<pc.Batch> | undefined;
  let holder: Map<pc.MeshInstance, pc.Batch>;

  internals.generate = function (groupIds) {
    held = new Set();
    holder = new Map();
    try {
      generate.call(this, groupIds);
    } finally {
      const unused = held;
      held = undefined;
      for (const batch of unused) destroyBatch.call(this, batch);
    }
  };
  internals.destroyBatch = function (batch) {
    const record = held && records.get(batch);
    if (!record) return destroyBatch.call(this, batch);
    held!.add(batch);
    for (const mi of record.parts.keys()) holder.set(mi, batch);
  };
  internals.create = function (instances, dynamic, groupId) {
    if (dynamic) return create.call(this, instances, dynamic, groupId);
    const shown = instances.filter((mi) => mi.visible),
      { stay, fresh } = divide(shown, groupId);
    for (const [batch, parts] of stay) {
      const record = records.get(batch)!;
      held!.delete(batch);
      if (parts.length < record.parts.size) {
        trim(record, parts);
        stats.trimmed++;
      } else stats.kept++;
      batch.origMeshInstances = parts;
      this._batchList.push(batch);
    }
    if (!stay.size) return make.call(this, instances, shown, groupId);
    // The caller adds the batch it gets back to the layers; these are ours to add.
    if (fresh.length) {
      const { layers, maxAabbSize } = this._batchGroups[groupId];
      for (const list of this.prepare(fresh, false, maxAabbSize)) make.call(this, list, list, groupId)?.addToLayers(this.scene, layers);
    }
    return stay.keys().next().value!;
  };
  // Which of these parts stay in the batch they are in, and which need a new one.
  function divide(shown: pc.MeshInstance[], groupId: number) {
    const stay = new Map<pc.Batch, pc.MeshInstance[]>(),
      fresh: pc.MeshInstance[] = [];
    if (!held?.size || !shown.length || !plain(shown[0])) return { stay, fresh: shown };
    for (const mi of shown) {
      const batch = holder.get(mi),
        record = batch && held.has(batch) && batch.batchGroupId === groupId ? records.get(batch) : undefined;
      if (!record || !same(record, mi)) fresh.push(mi);
      else if (stay.has(batch!)) stay.get(batch!)!.push(mi);
      else stay.set(batch!, [mi]);
    }
    if (!fresh.length) return { stay, fresh };
    let size = verticesOf(fresh);
    for (const [batch, parts, vertices] of [...stay].map(([b, p]) => [b, p, verticesOf(p)] as const).sort((a, b) => a[2] - b[2])) {
      if (vertices >= size * keptBatchRules.takeIn) break;
      stay.delete(batch);
      fresh.push(...parts);
      size += vertices;
    }
    return { stay, fresh };
  }
  function make(this: Internals, instances: pc.MeshInstance[], shown: pc.MeshInstance[], groupId: number) {
    const batch = create.call(this, instances, false, groupId),
      made = batch && shown.length ? recordOf(batch, shown) : undefined;
    if (made) {
      records.set(batch!, made);
      for (const mi of made.parts.keys()) owners.set(mi, batch!);
    }
    stats.made++;
    return batch;
  }
  return stats;
}
