import * as pc from "playcanvas";
import { giveBack } from "./give-back";

// The engine gathers a batch's corners in arrays, copies them into buffers and
// forgets the arrays; a batch it makes again leaves its old buffers behind too.
// While Spring Offensive loads, its soldiers join their batches a few at a time
// and the batches are made again each time: 1.7 GB of the 1.9 GB that loading
// left for the browser to clear, which it then did in the middle of the battle
// (649 MB in one 116 ms frame on the graphics test machine, 2026-12-28).
// Nothing reads any of it again, so it is given back at once.

type Internals = {
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): pc.Batch | null;
  collectBatchedMeshData(instances: pc.MeshInstance[], dynamic: boolean): { streams: Record<string, { buffer?: ArrayBufferView }> | null };
};

/** Install before anything else that wraps the batcher's `create`. */
export function installBatchMemory(batcher: pc.BatchManager) {
  const internals = batcher as unknown as Internals,
    { create, collectBatchedMeshData } = internals,
    meshes = pc.Mesh.prototype;
  let gathered: { buffer?: ArrayBufferView }[] = [];
  internals.collectBatchedMeshData = function (instances, dynamic) {
    const data = collectBatchedMeshData.call(this, instances, dynamic);
    if (data.streams) gathered.push(...Object.values(data.streams));
    return data;
  };
  internals.create = function (instances, dynamic, groupId) {
    const { setIndices } = meshes;
    meshes.setIndices = function (indices, count) {
      if (ArrayBuffer.isView(indices)) gathered.push({ buffer: indices });
      return setIndices.call(this, indices, count);
    };
    let batch: pc.Batch | null;
    try {
      batch = create.call(this, instances, dynamic, groupId);
    } finally {
      meshes.setIndices = setIndices;
      for (const { buffer } of gathered) giveBack(buffer);
      gathered = [];
    }
    if (batch) giveBackWhenDestroyed(batch);
    return batch;
  };
}

function giveBackWhenDestroyed(batch: pc.Batch) {
  const { destroy } = batch;
  batch.destroy = function (scene, layers) {
    const mesh = this.meshInstance?.mesh,
      // Buffers it shares with other batches were taken off it first (buffer-pages.ts).
      copies = [mesh?.vertexBuffer, mesh?.indexBuffer[0]].map((buffer) => buffer?.lock());
    destroy.call(this, scene, layers);
    // Still there: something else draws this mesh.
    if (mesh && !mesh.vertexBuffer) for (const copy of copies) giveBack(copy);
  };
}
