import * as pc from "playcanvas";
import { cornersOf, isShared, type MovedBatch } from "./buffer-pages";
import type { TrimmedBatch } from "./kept-batches";
import { mergeableCaster } from "./shadow-proxies";
import { give, type Span, take } from "./spans";

// A tree's shadow was drawn with every triangle of the tree: 700, most of them
// in round twigs a few centimetres thick, in two or three cascades. On Verdun
// that was 635,000 triangles a frame of 3.6 million, on a laptop whose graphics
// chip was held up by triangles (2026-12-28). A mesh may name fewer triangles
// between the same corners here, and a batch of such meshes casts with those.
// They sway as the tree does: corners, material and shader are the batch's own.
//
// Only for casters the shadow proxies (shadow-proxies.ts) leave alone. Batches
// that share a vertex buffer (buffer-pages.ts) share the list of these
// triangles too, so draw-runs.ts still sends their shadows as one draw.

const coarse = new WeakMap<pc.Mesh, readonly number[]>();
/** Has a mesh cast with these triangles, each three corners of its own. */
export const castCoarsely = (mesh: pc.Mesh, triangles: readonly number[]) => void coarse.set(mesh, triangles);
/** Has a mesh with the corners of another cast as that one does. */
export function castAlike(as: pc.Mesh, mesh: pc.Mesh) {
  const triangles = coarse.get(as);
  if (triangles) coarse.set(mesh, triangles);
}

type Batch = TrimmedBatch &
  MovedBatch & {
    meshInstance: pc.MeshInstance | null;
    addToLayers(scene: pc.Scene, layers: number[]): void;
    removeFromLayers(scene: pc.Scene, layers: number[]): void;
    destroy(scene: pc.Scene, layers: number[]): void;
  };
type Internals = { create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): Batch | null };
type List = { buffer: pc.IndexBuffer; triangles: Uint32Array; free: Span[]; users: number };
type Part = { mi: pc.MeshInstance; corner: number; triangles: readonly number[] };
type Caster = { instance: pc.MeshInstance; parts: Part[]; span: Span };

// One for all, so that draw-runs.ts may draw them together.
const node = new pc.GraphNode("coarse shadows");

export function installCoarseCasters(device: pc.GraphicsDevice, batcher: pc.BatchManager) {
  const internals = batcher as unknown as Internals,
    { create } = internals,
    lists = new Map<pc.VertexBuffer, List>();
  internals.create = function (instances, dynamic, groupId) {
    const batch = create.call(this, instances, dynamic, groupId),
      whole = batch?.meshInstance;
    if (dynamic || !whole?.castShadow || mergeableCaster(whole)) return batch;
    const parts = instances.filter((mi) => mi.visible);
    if (parts.length && parts.every((mi) => coarse.has(mi.mesh!))) new Coarse(device, lists, batch!, parts);
    return batch;
  };
}

class Coarse {
  private casters: Caster[] = [];
  private vertices: pc.VertexBuffer;
  private list?: List;

  constructor(
    private device: pc.GraphicsDevice,
    private lists: Map<pc.VertexBuffer, List>,
    private batch: Batch,
    instances: pc.MeshInstance[],
  ) {
    const whole = batch.meshInstance!;
    this.vertices = whole.mesh!.vertexBuffer;
    // The parts for each set of cascades cast by themselves (cascade-merge.ts puts trunks and limbs together).
    const byMask = new Map<number, Part[]>();
    let corner = 0;
    for (const mi of instances) {
      const part = { mi, corner, triangles: coarse.get(mi.mesh!)! },
        alike = byMask.get(mi.shadowCascadeMask);
      if (alike) alike.push(part);
      else byMask.set(mi.shadowCascadeMask, [part]);
      corner += mi.mesh!.vertexBuffer.numVertices;
    }
    for (const [mask, parts] of byMask) this.casters.push({ instance: this.caster(whole, mask, parts), parts, span: { from: 0, size: 0 } });
    whole.castShadow = false;
    this.settle();
    batch.moved = () => this.settle();
    batch.trimmed = (kept) => {
      for (const caster of this.casters) {
        caster.parts = caster.parts.filter(({ mi }) => kept.has(mi));
        this.write(caster);
      }
    };
    this.follow();
  }

  private caster(whole: pc.MeshInstance, mask: number, parts: Part[]) {
    const mesh = new pc.Mesh(this.device),
      box = parts[0].mi.aabb.clone();
    for (const { mi } of parts) box.add(mi.aabb);
    mesh.aabb = box;
    const instance = new pc.MeshInstance(mesh, whole.material!, node),
      from = whole as unknown as { _shaderDefs: number },
      to = instance as unknown as { _shaderDefs: number; _updateAabb: boolean };
    to._shaderDefs = from._shaderDefs;
    instance.flipFacesFactor = whole.flipFacesFactor;
    instance.castShadow = true;
    instance.shadowCascadeMask = mask;
    instance.aabb = box;
    to._updateAabb = false;
    return instance;
  }

  /** Finds room for the triangles next to those of the vertex buffer the batch now lies in. */
  private settle() {
    this.leave();
    const { mesh } = this.batch.meshInstance!,
      sizes = this.casters.map(({ parts }) => parts.reduce((n, { triangles }) => n + triangles.length, 0));
    this.vertices = mesh!.vertexBuffer;
    const list = this.listFor(sizes.reduce((a, b) => a + b, 0));
    this.list = list;
    list.users++;
    this.casters.forEach((caster, i) => {
      caster.span = take(list.free, sizes[i])!;
      const own = caster.instance.mesh!;
      own.vertexBuffer = this.vertices;
      own.indexBuffer[0] = list.buffer;
      own.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: caster.span.from, baseVertex: 0, count: sizes[i], indexed: true };
      this.write(caster);
    });
  }

  private write({ instance, parts, span }: Caster) {
    const { from } = cornersOf(this.batch.meshInstance!.mesh!),
      list = this.list!;
    let at = span.from;
    for (const { corner, triangles } of parts) for (const i of triangles) list.triangles[at++] = i + corner + from;
    instance.mesh!.primitive[0].count = at - span.from;
    if (at > span.from) list.buffer.unlock(span.from * 4, (at - span.from) * 4);
  }

  private listFor(size: number) {
    const have = this.lists.get(this.vertices);
    // Each caster of a batch must find room, and they are given it one after another.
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
    for (const { span } of this.casters) give(list.free, span);
    if (--list.users) return;
    if (this.lists.get(this.vertices) === list) this.lists.delete(this.vertices);
    list.buffer.destroy();
  }

  private follow() {
    const { batch } = this,
      { addToLayers, removeFromLayers, destroy } = batch,
      instances = this.casters.map(({ instance }) => instance),
      each = (scene: pc.Scene, layers: number[], run: (layer: pc.Layer) => void) => {
        for (const id of layers) {
          const layer = scene.layers.getLayerById(id);
          if (layer) run(layer);
        }
      };
    batch.addToLayers = function (scene, layers) {
      addToLayers.call(this, scene, layers);
      each(scene, layers, (l) => l.addShadowCasters(instances));
    };
    batch.removeFromLayers = function (scene, layers) {
      removeFromLayers.call(this, scene, layers);
      each(scene, layers, (l) => l.removeShadowCasters(instances));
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
