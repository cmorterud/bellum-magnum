import * as pc from "playcanvas";
import { destroyBuffer } from "./give-back";
import { described, type Element, numbersOf, pack, packedElements, packMesh } from "./packed-corners";
import { give, type Span, take } from "./spans";

// A static batch is one material's pieces in one 32 m cell, with buffers of its
// own, so a wood or a trench line is the same material drawn dozens of times
// over: 291 of the 570 things in view on Spring Offensive, of 27 materials.
// The graphics card can draw many stretches of one buffer at once, so batches
// of one vertex format lie together in large buffers here, and draw-runs.ts
// draws those of one material together. A batch keeps its mesh, box and
// triangles, so everything else goes on as if its buffers were its own.

// They move there once the map is built, packed by material. Later ones (a
// wall comes down) go straight to where there is room.

export const bufferPageRules = {
  // Corners in one buffer, at most, and in one made during a battle. The first
  // of those for a vertex format is small, and each more twice the last: on
  // Gallipoli five of full size held little (January 2027).
  most: 262144,
  later: 32768,
  first: 8192,
  // Triangle corners to a corner in those: scenery made again has 3.5. With
  // two, buffers were full of triangles with a third of their corners free.
  joins: 4,
  // Room left over for batches made again in battle.
  spare: 1 / 16,
};

type Page = {
  key: string;
  vertices: pc.VertexBuffer;
  indices: pc.IndexBuffer;
  list: Uint32Array;
  freeVertices: Span[];
  freeIndices: Span[];
  used: number;
  /** Made during a battle. */
  later?: boolean;
};
type Slot = { page: Page; vertices: Span; indices: Span };
/** How a mesh's corners are kept in a page: each element, and whether it is packed (packed-corners.ts). */
type Layout = { elements: Element[]; packed: boolean[]; key: string };
/** A batch may have something of its own to do when its buffers move (cascade-merge.ts). */
export type MovedBatch = pc.Batch & { moved?(): void };
type Batcher = {
  _batchList: MovedBatch[];
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): pc.Batch | null;
};

const slots = new WeakMap<pc.Mesh, Slot>(),
  shared = new WeakSet<pc.VertexBuffer>();

/** Whether these buffers hold many meshes, each a stretch. */
export const isShared = (buffer: pc.VertexBuffer) => shared.has(buffer);
/** For meshes that share a buffer from the start (mesh-cells.ts). */
export const share = (buffer: pc.VertexBuffer) => void shared.add(buffer);
/** Where a mesh's corners lie in its vertex buffer. */
export const cornersOf = (mesh: pc.Mesh): Span => slots.get(mesh)?.vertices ?? { from: 0, size: mesh.vertexBuffer.numVertices };

const movable = ({ vertexBuffer, indexBuffer, primitive: [primitive] }: pc.Mesh, most: number) =>
  !!vertexBuffer &&
  !!indexBuffer[0] &&
  primitive?.indexed &&
  !primitive.base &&
  !shared.has(vertexBuffer) &&
  !(vertexBuffer.format as unknown as { interleaved: boolean }).interleaved &&
  vertexBuffer.numVertices <= most;
const elementsOf = (buffer: pc.VertexBuffer) => buffer.format.elements as unknown as Element[];
const layouts = new WeakMap<pc.VertexBuffer, Layout>();
function layoutOf(buffer: pc.VertexBuffer): Layout {
  let layout = layouts.get(buffer);
  if (!layout) {
    const elements = elementsOf(buffer),
      packed = packedElements(buffer),
      key = elements.map((e, i) => Object.values(described(e, packed[i])).join()).join(" ");
    layouts.set(buffer, (layout = { elements, packed, key }));
  }
  return layout;
}

// Makes the buffer on the graphics card without sending the page's empty copy.
function reserve(buffer: pc.VertexBuffer | pc.IndexBuffer) {
  const gl = (buffer.device as unknown as { gl?: WebGL2RenderingContext }).gl,
    impl = (buffer as unknown as { impl?: { bufferId?: WebGLBuffer | null } }).impl;
  if (!gl || !impl) return;
  const target = buffer instanceof pc.VertexBuffer ? gl.ARRAY_BUFFER : gl.ELEMENT_ARRAY_BUFFER;
  impl.bufferId = gl.createBuffer();
  gl.bindBuffer(target, impl.bufferId);
  gl.bufferData(target, buffer.lock().byteLength, gl.STATIC_DRAW);
}

export class BufferPages {
  private pages: Page[] = [];
  constructor(
    private device: pc.GraphicsDevice,
    private rules = bufferPageRules,
  ) {}
  get size() {
    return this.pages.length;
  }

  /** Moves a mesh into a shared buffer: this one, or the first with room. */
  adopt(mesh: pc.Mesh, into?: Page) {
    if (!movable(mesh, this.rules.most)) return false;
    const own = mesh.vertexBuffer,
      ownIndices = mesh.indexBuffer[0],
      primitive = mesh.primitive[0];
    if (!own || !ownIndices || !primitive?.indexed || primitive.base || own.format.interleaved || own.numVertices > this.rules.most)
      return false;
    const layout = layoutOf(own),
      { elements, packed } = layout,
      slot = (into && this.fit(into, own.numVertices, primitive.count)) ?? this.room(layout, own.numVertices, primitive.count),
      { page } = slot,
      first = slot.vertices.from,
      from = new Uint8Array(own.lock() as ArrayBuffer),
      to = new Uint8Array(page.vertices.lock() as ArrayBuffer);
    elementsOf(page.vertices).forEach(({ offset, size }, i) => {
      const e = elements[i],
        bytes = own.numVertices * size;
      if (packed[i]) pack(e.name, numbersOf(own, e), e.numComponents, to.buffer as ArrayBuffer, offset + first * size);
      else to.set(from.subarray(e.offset, e.offset + bytes), offset + first * size);
      page.vertices.unlock(offset + first * size, bytes);
    });
    const storage = ownIndices.lock() as ArrayBuffer,
      list = ownIndices.getFormat() === pc.INDEXFORMAT_UINT32 ? new Uint32Array(storage) : new Uint16Array(storage),
      base = slot.indices.from;
    for (let i = 0; i < primitive.count; i++) page.list[base + i] = list[i] + first;
    page.indices.unlock(base * 4, primitive.count * 4);
    destroyBuffer(own);
    destroyBuffer(ownIndices);
    mesh.vertexBuffer = page.vertices;
    mesh.indexBuffer[0] = page.indices;
    mesh.primitive[0] = { ...primitive, base };
    slots.set(mesh, slot);
    return true;
  }

  /** Before the mesh is destroyed: takes the shared buffers off it and gives its room back. */
  release(mesh: pc.Mesh) {
    const slot = slots.get(mesh);
    if (!slot) return;
    slots.delete(mesh);
    mesh.vertexBuffer = null as unknown as pc.VertexBuffer;
    mesh.indexBuffer.length = 0;
    const { page } = slot;
    give(page.freeVertices, slot.vertices);
    give(page.freeIndices, slot.indices);
    if (--page.used) return;
    // One is kept for the next batch of its format: in a shelled battle there
    // is one within seconds, and two buffers in three were made for nothing.
    if (page.later && !this.pages.some((p) => p !== page && p.key === page.key && !p.used && p.later)) return;
    this.pages.splice(this.pages.indexOf(page), 1);
    destroyBuffer(page.vertices);
    destroyBuffer(page.indices);
  }

  /** Moves these, packed tight, those of one material side by side. A step a batch. */
  *gather(batches: MovedBatch[]) {
    const formats = new Map<string, MovedBatch[]>();
    for (const batch of batches) {
      const mesh = batch.meshInstance?.mesh;
      if (!mesh || !movable(mesh, this.rules.most)) continue;
      const { key } = layoutOf(mesh.vertexBuffer),
        alike = formats.get(key);
      if (alike) alike.push(batch);
      else formats.set(key, [batch]);
    }
    for (const alike of formats.values()) {
      alike.sort((a, b) => a.meshInstance!.material!.id - b.meshInstance!.material!.id);
      for (let i = 0, end = 0; i < alike.length; i = end) {
        let vertices = 0,
          indices = 0;
        for (; end < alike.length; end++) {
          const mesh = alike[end].meshInstance!.mesh!;
          if (vertices + mesh.vertexBuffer.numVertices > this.rules.most) break;
          vertices += mesh.vertexBuffer.numVertices;
          indices += mesh.primitive[0].count;
        }
        const spare = 1 + this.rules.spare,
          page = this.page(layoutOf(alike[i].meshInstance!.mesh!.vertexBuffer), Math.ceil(vertices * spare), Math.ceil(indices * spare));
        for (const batch of alike.slice(i, end)) {
          this.adopt(batch.meshInstance!.mesh!, page);
          batch.moved?.();
          yield;
        }
      }
    }
  }

  private room(layout: Layout, vertices: number, indices: number): Slot {
    const { key } = layout;
    for (const page of this.pages) {
      const slot = page.key === key && this.fit(page, vertices, indices);
      if (slot) return slot;
    }
    const before = this.pages.filter((p) => p.later && p.key === key).length,
      size = Math.max(vertices, Math.min(this.rules.later, this.rules.first * 2 ** before)),
      page = this.page(layout, size, Math.max(indices, size * this.rules.joins));
    page.later = true;
    return this.fit(page, vertices, indices)!;
  }

  private fit(page: Page, vertices: number, indices: number): Slot | undefined {
    const v = take(page.freeVertices, vertices);
    if (!v) return undefined;
    const i = take(page.freeIndices, indices);
    if (!i) {
      give(page.freeVertices, v);
      return undefined;
    }
    page.used++;
    return { page, vertices: v, indices: i };
  }

  private page({ key, elements, packed }: Layout, vertices: number, count: number): Page {
    const format = new pc.VertexFormat(
        this.device,
        elements.map((e, i) => described(e, packed[i])),
        vertices,
      ),
      buffer = new pc.VertexBuffer(this.device, format, vertices),
      indices = new pc.IndexBuffer(this.device, pc.INDEXFORMAT_UINT32, count);
    reserve(buffer);
    reserve(indices);
    shared.add(buffer);
    const page: Page = {
      key,
      vertices: buffer,
      indices,
      list: new Uint32Array(indices.lock() as ArrayBuffer),
      freeVertices: [{ from: 0, size: vertices }],
      freeIndices: [{ from: 0, size: count }],
      used: 0,
    };
    this.pages.push(page);
    return page;
  }
}

/**
 * Install before anything else that wraps the batcher's `create`: they see the
 * moved mesh. `gather` moves the batches there are, and from then on new ones
 * move as they are made; `wait` ends that, for the next map.
 */
export function installBufferPages(device: pc.GraphicsDevice, batcher: pc.BatchManager, pages = new BufferPages(device)) {
  const internals = batcher as unknown as Batcher,
    { create } = internals;
  let gathered = false;
  internals.create = function (instances, dynamic, groupId) {
    if (dynamic) {
      const moving = create.call(this, instances, dynamic, groupId);
      if (moving?.meshInstance?.mesh) packMesh(moving.meshInstance.mesh);
      return moving;
    }
    const batch = gathered ? quietly(() => create.call(this, instances, dynamic, groupId)) : create.call(this, instances, dynamic, groupId),
      mesh = batch?.meshInstance?.mesh;
    if (!batch || !mesh) return batch;
    if (gathered && !pages.adopt(mesh)) {
      mesh.vertexBuffer?.unlock();
      mesh.indexBuffer[0]?.unlock();
    }
    const { destroy } = batch;
    batch.destroy = function (scene, layers) {
      if (this.meshInstance) {
        // It leaves the layers with its mesh whole.
        this.removeFromLayers(scene, layers);
        pages.release(mesh);
      }
      destroy.call(this, scene, layers);
    };
    return batch;
  };
  return {
    pages,
    *gather() {
      yield* pages.gather(internals._batchList.filter((b) => !b.dynamic));
      gathered = true;
    },
    wait() {
      gathered = false;
    },
  };
}

// Lets the batcher fill buffers without sending them: they are about to be moved.
function quietly<T>(run: () => T): T {
  const vertices = pc.VertexBuffer.prototype,
    indices = pc.IndexBuffer.prototype,
    own = [vertices.unlock, indices.unlock] as const;
  vertices.unlock = indices.unlock = () => {};
  try {
    return run();
  } finally {
    [vertices.unlock, indices.unlock] = own;
  }
}
