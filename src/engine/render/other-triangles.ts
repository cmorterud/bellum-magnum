import * as pc from "playcanvas";
import { cornersOf, isShared, type MovedBatch } from "./buffer-pages";
import type { TrimmedBatch } from "./kept-batches";
import { give, type Span, take } from "./spans";

// A batch drawn with other triangles between the same corners: a tree's shadow
// (coarse-casters.ts), a wall seen from far off (far-shapes.ts). The corners
// are the batch's own. Batches that share a vertex buffer (buffer-pages.ts)
// share the list of these triangles too, so draw-runs.ts still sends them as
// one draw.

export type Batch = TrimmedBatch &
  MovedBatch & {
    meshInstance: pc.MeshInstance | null;
    addToLayers(scene: pc.Scene, layers: number[]): void;
    removeFromLayers(scene: pc.Scene, layers: number[]): void;
    destroy(scene: pc.Scene, layers: number[]): void;
  };
export type Internals = { create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): Batch | null };
type List = { buffer: pc.IndexBuffer; triangles: Uint32Array; free: Span[]; users: number };
/** One of the things in the batch: where its corners start, and its triangles between them. */
export type Part = { mi: pc.MeshInstance; corner: number; triangles: ArrayLike<number> };
type Drawn = { instance: pc.MeshInstance; parts: Part[]; span: Span };
/** Where these are drawn. */
export interface Place {
  node: pc.GraphNode;
  add(layer: pc.Layer, instances: pc.MeshInstance[]): void;
  remove(layer: pc.Layer, instances: pc.MeshInstance[]): void;
}
/** The lists there are, by vertex buffer: one map for each user of this. */
export type Lists = Map<pc.VertexBuffer, List>;

export class OtherTriangles {
  private drawn: Drawn[] = [];
  private vertices: pc.VertexBuffer;
  private list?: List;

  /** `sets`: the parts drawn by each instance, which `dress` gets to see first. */
  constructor(
    private device: pc.GraphicsDevice,
    private lists: Lists,
    private batch: Batch,
    private place: Place,
    sets: Part[][],
    dress: (instance: pc.MeshInstance, set: number) => void,
  ) {
    const whole = batch.meshInstance!;
    this.vertices = whole.mesh!.vertexBuffer;
    sets.forEach((parts, i) => {
      const instance = this.make(whole, parts);
      dress(instance, i);
      this.drawn.push({ instance, parts, span: { from: 0, size: 0 } });
    });
    this.settle();
    const { moved, trimmed } = batch;
    batch.moved = () => {
      moved?.();
      this.settle();
    };
    batch.trimmed = (kept) => {
      trimmed?.(kept);
      for (const one of this.drawn) {
        one.parts = one.parts.filter(({ mi }) => kept.has(mi));
        this.write(one);
      }
    };
    this.follow();
  }

  private make(whole: pc.MeshInstance, parts: Part[]) {
    const mesh = new pc.Mesh(this.device),
      box = parts[0].mi.aabb.clone();
    for (const { mi } of parts) box.add(mi.aabb);
    mesh.aabb = box;
    const instance = new pc.MeshInstance(mesh, whole.material!, this.place.node),
      from = whole as unknown as { _shaderDefs: number },
      to = instance as unknown as { _shaderDefs: number; _updateAabb: boolean };
    to._shaderDefs = from._shaderDefs;
    instance.flipFacesFactor = whole.flipFacesFactor;
    instance.aabb = box;
    to._updateAabb = false;
    return instance;
  }

  /** Finds room for the triangles next to those of the vertex buffer the batch now lies in. */
  private settle() {
    this.leave();
    const { mesh } = this.batch.meshInstance!,
      sizes = this.drawn.map(({ parts }) => parts.reduce((n, { triangles }) => n + triangles.length, 0));
    this.vertices = mesh!.vertexBuffer;
    const list = this.listFor(sizes.reduce((a, b) => a + b, 0));
    this.list = list;
    list.users++;
    this.drawn.forEach((one, i) => {
      one.span = take(list.free, sizes[i])!;
      const own = one.instance.mesh!;
      own.vertexBuffer = this.vertices;
      own.indexBuffer[0] = list.buffer;
      own.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: one.span.from, baseVertex: 0, count: sizes[i], indexed: true };
      this.write(one);
    });
  }

  private write({ instance, parts, span }: Drawn) {
    const { from } = cornersOf(this.batch.meshInstance!.mesh!),
      list = this.list!;
    let at = span.from;
    for (const { corner, triangles } of parts)
      for (let i = 0; i < triangles.length; i++) list.triangles[at++] = triangles[i] + corner + from;
    instance.mesh!.primitive[0].count = at - span.from;
    if (at > span.from) list.buffer.unlock(span.from * 4, (at - span.from) * 4);
  }

  private listFor(size: number) {
    const have = this.lists.get(this.vertices);
    // Each instance of a batch must find room, and they are given it one after another.
    if (have?.free.some((s) => s.size >= size)) return have;
    const room = isShared(this.vertices) && !have ? Math.max(size, this.vertices.numVertices) : size,
      triangles = new Uint32Array(room),
      list: List = {
        buffer: new pc.IndexBuffer(this.device, pc.INDEXFORMAT_UINT32, room, pc.BUFFER_STATIC, triangles.buffer),
        triangles,
        free: [{ from: 0, size: room }],
        users: 0,
      };
    if (!have) this.lists.set(this.vertices, list);
    return list;
  }

  private leave() {
    const { list } = this;
    if (!list) return;
    this.list = undefined;
    for (const { span } of this.drawn) give(list.free, span);
    if (--list.users) return;
    if (this.lists.get(this.vertices) === list) this.lists.delete(this.vertices);
    list.buffer.destroy();
  }

  private follow() {
    const { batch, place } = this,
      { addToLayers, removeFromLayers, destroy } = batch,
      instances = this.drawn.map(({ instance }) => instance),
      each = (scene: pc.Scene, layers: number[], run: (layer: pc.Layer) => void) => {
        for (const id of layers) {
          const layer = scene.layers.getLayerById(id);
          if (layer) run(layer);
        }
      };
    batch.addToLayers = function (scene, layers) {
      addToLayers.call(this, scene, layers);
      each(scene, layers, (l) => place.add(l, instances));
    };
    batch.removeFromLayers = function (scene, layers) {
      removeFromLayers.call(this, scene, layers);
      each(scene, layers, (l) => place.remove(l, instances));
    };
    const end = () => {
      this.leave();
      for (const instance of instances) {
        // The buffers are the batch's and the list's.
        instance.mesh!.vertexBuffer = null as unknown as pc.VertexBuffer;
        instance.mesh!.indexBuffer.length = 0;
        instance.destroy();
      }
    };
    batch.destroy = function (scene, layers) {
      const alive = !!this.meshInstance;
      destroy.call(this, scene, layers);
      if (alive) end();
    };
  }
}
