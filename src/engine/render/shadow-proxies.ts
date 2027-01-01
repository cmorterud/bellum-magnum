import * as pc from "playcanvas";
import { cornersOf } from "./buffer-pages";
import { fineFace } from "./fine-faces";
import { indicesOf, keptBatchRules } from "./kept-batches";
import { fineFacePacked } from "./packed-corners";
import { StillCasters, type StillShape } from "./still-casters";

// Static scenery is batched by material: one draw per material per 32 m cell
// (src/engine/render/scenery-batches.ts), so a cell of trench revetments, posts, sandbags,
// crates and ruins is thirty-odd draws. The shadow pass draws every one of
// them again for each cascade it renders, although a shadow map only needs
// depth and the materials make no difference there. On Spring Offensive
// that was ~1,100 of ~1,500 shadow draws a frame (Dec 20 T4 profile), and the
// GPU runner showed the frame bound by draw calls, not pixels: half the
// resolution or no MSAA saved nothing, no shadows saved 6 ms.
//
// So after each static batch group is (re)generated, its plain opaque batches
// are merged into one position-only shape per group (and shadow cascade mask),
// drawn into the shadow maps and nowhere else (still-casters.ts), and the
// batches themselves stop casting. Shadows land exactly where they did.
//
// Left as they are: dynamic batches (soldiers), and any batch whose shadow
// depends on its material: alpha-tested or blended surfaces, and vertex
// shader chunks (wind sway moves the caster).
//
// Faces marked too fine to matter (fine-faces.ts) are left out.

interface Batch {
  batchGroupId: number;
  dynamic: boolean;
  meshInstance: pc.MeshInstance | null;
}
interface Group {
  dynamic: boolean;
  layers: number[];
}
interface Batcher {
  _batchList: Batch[];
  _batchGroups: Record<number, Group>;
  generate(groupIds?: number[]): void;
  removeGroup(id: number): void;
}
// A source, where its vertices start in the proxy, and how many indices it had.
type Source = { mi: pc.MeshInstance; vertex: number; count: number; fine?: Uint8Array };
type Proxy = { shape: StillShape; indices: Uint32Array; mask: number; sources: Source[] };

export const shadowProxyRules = {
  // A group with fewer mergeable batches than this keeps its own casters.
  minBatches: 1,
  // Milliseconds a frame spent making proxies (at least one group a frame).
  budgetMs: 2,
};

// Whether a batch's shadow can be drawn by a plain depth mesh instead.
export const mergeableCaster = (instance: pc.MeshInstance) =>
  instance.visible && !instance.skinInstance && !instance.morphInstance && plainCaster(instance);

// Whether its shadow is that of its bare shape, whatever its material.
export function plainCaster(instance: pc.MeshInstance) {
  if (!instance.castShadow) return false;
  const parameters = instance.parameters as unknown as Map<string, unknown> | Record<string, unknown> | undefined;
  if (parameters && (parameters instanceof Map ? parameters.size : Object.keys(parameters).length)) return false;
  const m = instance.material as pc.StandardMaterial & { alphaTest?: number; opacityMap?: unknown };
  if (!m || m.blendType !== pc.BLEND_NONE || (m.alphaTest ?? 0) > 0 || m.opacityMap) return false;
  const chunks = (m as unknown as { getShaderChunks?: () => { keys?: () => Iterable<string> } }).getShaderChunks?.();
  const keys = chunks?.keys ? [...chunks.keys()] : [];
  return !keys.some((k) => /VS$/.test(k));
}

// World-space positions and indices of a static batch's mesh, read from the
// buffers the batcher filled (it keeps their storage on the CPU).
function trianglesOf(
  mesh: pc.Mesh,
): { positions: Float32Array; indices: ArrayLike<number>; first: number; fine: Uint8Array | undefined } | null {
  const vb = mesh.vertexBuffer,
    list = indicesOf(mesh),
    primitive = mesh.primitive?.[0];
  if (!vb || !list || !primitive || primitive.type !== pc.PRIMITIVE_TRIANGLES) return null;
  const element = vb.format.elements.find((e) => e.name === pc.SEMANTIC_POSITION);
  if (!element || element.dataType !== pc.TYPE_FLOAT32 || element.numComponents < 3) return null;
  // Interleaved or not, an element says where it starts and its stride.
  const { from: first, size } = cornersOf(mesh),
    stride = element.stride / 4,
    storage = vb.lock() as ArrayBuffer,
    source = new Float32Array(storage, 0, storage.byteLength >> 2),
    positions = new Float32Array(size * 3);
  for (let i = 0, j = element.offset / 4 + first * stride; i < size; i++, j += stride) {
    positions[i * 3] = source[j];
    positions[i * 3 + 1] = source[j + 1];
    positions[i * 3 + 2] = source[j + 2];
  }
  return { positions, indices: list.subarray(0, primitive.count), first, fine: fineCorners(vb, first, size) };
}

// Which corners belong to fine faces, if any do.
function fineCorners(vb: pc.VertexBuffer, first: number, size: number): Uint8Array | undefined {
  const colour = vb.format.elements.find((e) => e.name === pc.SEMANTIC_COLOR),
    packed = colour?.dataType === pc.TYPE_UINT8;
  if (!colour || (!packed && colour.dataType !== pc.TYPE_FLOAT32) || colour.numComponents !== 4) return undefined;
  const memory = vb.lock() as ArrayBuffer,
    source = packed ? new Uint8Array(memory) : new Float32Array(memory),
    each = source.BYTES_PER_ELEMENT,
    mark = packed ? fineFacePacked : fineFace,
    stride = colour.stride / each;
  let fine: Uint8Array | undefined;
  for (let i = 0, j = colour.offset / each + first * stride + 3; i < size; i++, j += stride)
    if (source[j] === mark) (fine ??= new Uint8Array(size))[i] = 1;
  return fine;
}

// Copies a source's triangles that cast into `list` from `k` on; where it ended.
function castingTriangles(from: ArrayLike<number>, count: number, first: number, source: Source, list: Uint32Array, k: number) {
  const { fine, vertex } = source;
  for (let n = 0; n < count; n += 3) {
    if (fine?.[from[n] - first]) continue;
    for (let c = 0; c < 3; c++) list[k++] = from[n + c] - first + vertex;
  }
  return k;
}

export function installShadowProxies(app: pc.AppBase, batcher: pc.BatchManager, rules = shadowProxyRules, casters = new StillCasters(app)) {
  const internals = batcher as unknown as Batcher;
  const proxies = new Map<number, Proxy[]>();
  const stats = { groups: 0, proxies: 0 };

  const dropProxy = (id: number) => {
    for (const p of proxies.get(id) ?? []) p.shape.remove();
    proxies.delete(id);
  };

  // A proxy stays right while its batches do (kept-batches.ts), but for the
  // triangles they have since given up and the batches that are gone.
  const refresh = (proxy: Proxy, sources: ReadonlySet<pc.MeshInstance>) => {
    const left = proxy.sources.filter((s) => sources.has(s.mi));
    if (left.length === proxy.sources.length && left.every((s) => s.count === s.mi.mesh!.primitive[0].count)) return;
    const list = proxy.indices;
    let k = 0;
    for (const s of left) {
      const { count } = s.mi.mesh!.primitive[0],
        from = indicesOf(s.mi.mesh!)!;
      k = castingTriangles(from, count, cornersOf(s.mi.mesh!).from, s, list, k);
      s.count = count;
    }
    proxy.sources = left;
    proxy.shape.trim(list, k);
  };
  const verticesOf = (list: Iterable<pc.MeshInstance>) => {
    let n = 0;
    for (const mi of list) n += mi.mesh ? cornersOf(mi.mesh).size : 0;
    return n;
  };
  // The old proxies worth keeping, and the batches that need a new one: those
  // no proxy has, and those of proxies not much larger than all of that.
  const divide = (old: Proxy[], sources: pc.MeshInstance[]) => {
    const all = new Set(sources),
      loose = new Set(sources),
      stay = old
        .map((proxy) => ({ proxy, left: proxy.sources.map((s) => s.mi).filter((mi) => all.has(mi)) }))
        .filter(({ left }) => left.length)
        .map((p) => ({ ...p, vertices: verticesOf(p.left) }))
        .sort((a, b) => b.vertices - a.vertices);
    for (const { left } of stay) for (const mi of left) loose.delete(mi);
    for (let size = verticesOf(loose); loose.size && stay.length && stay.at(-1)!.vertices < size * keptBatchRules.takeIn; ) {
      const { left, vertices } = stay.pop()!;
      for (const mi of left) loose.add(mi);
      size += vertices;
    }
    return { stay: stay.map((p) => p.proxy), loose: [...loose], all };
  };

  const rebuild = (id: number) => {
    const old = proxies.get(id) ?? [];
    // Batches kept from before cast for themselves again unless merged below.
    for (const p of old) for (const { mi } of p.sources) mi.castShadow = true;
    proxies.delete(id);
    const group = internals._batchGroups[id];
    if (!group || group.dynamic) {
      for (const p of old) p.shape.remove();
      return;
    }
    const buckets = new Map<number, pc.MeshInstance[]>();
    for (const b of internals._batchList) {
      const mi = b.meshInstance;
      if (b.batchGroupId !== id || b.dynamic || !mi || !mergeableCaster(mi)) continue;
      const list = buckets.get(mi.shadowCascadeMask) ?? [];
      list.push(mi);
      buckets.set(mi.shadowCascadeMask, list);
    }
    const made: Proxy[] = [];
    for (const [mask, sources] of buckets) {
      if (sources.length < rules.minBatches) continue;
      const { stay, loose, all } = divide(
        old.filter((p) => p.mask === mask),
        sources,
      );
      for (const proxy of stay) {
        refresh(proxy, all);
        for (const { mi } of proxy.sources) mi.castShadow = false;
        made.push(proxy);
        old.splice(old.indexOf(proxy), 1);
      }
      const parts = loose.map((mi) => ({ mi, t: mi.mesh ? trianglesOf(mi.mesh) : null }));
      if (!parts.length || parts.some((p) => !p.t)) continue;
      let vertices = 0,
        count = 0;
      for (const p of parts) {
        vertices += p.t!.positions.length / 3;
        count += p.t!.indices.length;
      }
      const positions = new Float32Array(vertices * 3),
        indices = new Uint32Array(count);
      let v = 0,
        k = 0;
      const box = new pc.BoundingBox();
      const merged: Source[] = [];
      parts.forEach(({ mi, t }, i) => {
        const source = { mi, vertex: v, count: t!.indices.length, fine: t!.fine };
        merged.push(source);
        positions.set(t!.positions, v * 3);
        k = castingTriangles(t!.indices, source.count, t!.first, source, indices, k);
        v += t!.positions.length / 3;
        if (i === 0) box.copy(mi.aabb);
        else box.add(mi.aabb);
      });
      // Both faces, so a material that drew either side still casts.
      const shape = casters.add({ cull: pc.CULLFACE_NONE, cascades: mask, layers: [...group.layers], sorted: true });
      shape.set(positions, indices, box, k);
      for (const { mi } of parts) mi.castShadow = false;
      made.push({ shape, indices, mask, sources: merged });
    }
    for (const p of old) p.shape.remove();
    if (made.length) proxies.set(id, made);
  };

  // A generate only marks its groups; the proxies are made once a frame,
  // after the batcher's own per-frame update, within a time budget (a map's
  // build and a barrage regenerate the same groups many times over). A group
  // not yet done keeps its batches or its last proxy casting, so shadows never
  // go missing (one of something just destroyed may last a few frames).
  const dirty = new Set<number>();
  const generate = internals.generate;
  internals.generate = function (groupIds?: number[]) {
    // Copied first: the engine empties its own dirty list in place.
    const ids = (groupIds ? [...groupIds] : Object.keys(this._batchGroups)).map(Number);
    generate.call(this, groupIds);
    // New batches cast until their proxy is made; the last proxy stays until then.
    for (const id of ids) dirty.add(id);
  };
  const updateAll = (internals as unknown as { updateAll(): void }).updateAll;
  (internals as unknown as { updateAll(): void }).updateAll = function () {
    updateAll.call(this);
    if (!dirty.size) return;
    const start = performance.now();
    for (const id of dirty) {
      dirty.delete(id);
      rebuild(id);
      if (performance.now() - start > rules.budgetMs) break;
    }
    stats.groups = proxies.size;
    stats.proxies = [...proxies.values()].reduce((n, list) => n + list.length, 0);
  };
  const removeGroup = internals.removeGroup;
  internals.removeGroup = function (id: number) {
    dirty.delete(id);
    dropProxy(id);
    removeGroup.call(this, id);
  };
  return stats;
}
