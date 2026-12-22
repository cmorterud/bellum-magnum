import * as pc from "playcanvas";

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
// are merged into one position-only mesh per group (and shadow cascade mask)
// that is only a shadow caster: it is added to the layers' shadow casters,
// never to their drawn instances, and the batches themselves stop casting.
// Shadows land exactly where they did; the cascades draw a few dozen meshes
// instead of a thousand.
//
// Left as they are: dynamic batches (soldiers), and any batch whose shadow
// depends on its material: alpha-tested or blended surfaces, and vertex
// shader chunks (wind sway moves the caster).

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
type Proxy = { instance: pc.MeshInstance; layers: number[] };

export const shadowProxyRules = {
  // A group with fewer mergeable batches than this keeps its own casters.
  minBatches: 2,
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
function trianglesOf(mesh: pc.Mesh): { positions: Float32Array; indices: ArrayLike<number> } | null {
  const vb = mesh.vertexBuffer as unknown as { storage?: ArrayBuffer; format: pc.VertexFormat; numVertices: number } | null;
  const ib = (mesh.indexBuffer?.[0] ?? null) as unknown as { storage?: ArrayBuffer; format: number } | null;
  const primitive = mesh.primitive?.[0];
  if (!vb?.storage || !ib?.storage || !primitive || primitive.type !== pc.PRIMITIVE_TRIANGLES) return null;
  const element = vb.format.elements.find((e) => e.name === pc.SEMANTIC_POSITION);
  if (!element || element.dataType !== pc.TYPE_FLOAT32 || element.numComponents < 3) return null;
  // Interleaved or not, an element says where it starts and its stride.
  const stride = element.stride / 4,
    offset = element.offset / 4,
    source = new Float32Array(vb.storage, 0, (vb.format.size * vb.numVertices) / 4),
    positions = new Float32Array(vb.numVertices * 3);
  for (let i = 0, j = offset; i < vb.numVertices; i++, j += stride) {
    positions[i * 3] = source[j];
    positions[i * 3 + 1] = source[j + 1];
    positions[i * 3 + 2] = source[j + 2];
  }
  const all = ib.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(ib.storage) : new Uint16Array(ib.storage);
  return { positions, indices: all.subarray(primitive.base, primitive.base + primitive.count) };
}

export function installShadowProxies(app: pc.AppBase, batcher: pc.BatchManager, rules = shadowProxyRules) {
  const internals = batcher as unknown as Batcher;
  const device = app.graphicsDevice;
  const proxies = new Map<number, Proxy[]>();
  const node = new pc.GraphNode("shadow proxy");
  const material = new pc.StandardMaterial();
  // Depth only: both faces, so a material that drew either side still casts.
  material.cull = pc.CULLFACE_NONE;
  material.update();
  const stats = { groups: 0, proxies: 0 };

  const dropProxy = (id: number) => {
    for (const p of proxies.get(id) ?? []) {
      for (const layerId of p.layers) app.scene.layers.getLayerById(layerId)?.removeShadowCasters([p.instance]);
      p.instance.mesh?.destroy();
    }
    proxies.delete(id);
  };

  const rebuild = (id: number) => {
    dropProxy(id);
    const group = internals._batchGroups[id];
    if (!group || group.dynamic) return;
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
      const parts = sources.map((mi) => ({ mi, t: mi.mesh ? trianglesOf(mi.mesh) : null }));
      if (parts.some((p) => !p.t)) continue;
      let vertices = 0,
        count = 0;
      for (const p of parts) {
        vertices += p.t!.positions.length / 3;
        count += p.t!.indices.length;
      }
      const positions = new Float32Array(vertices * 3),
        indices = vertices > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      let v = 0,
        k = 0;
      const box = new pc.BoundingBox();
      parts.forEach(({ mi, t }, i) => {
        positions.set(t!.positions, v * 3);
        for (let n = 0; n < t!.indices.length; n++) indices[k++] = t!.indices[n] + v;
        v += t!.positions.length / 3;
        if (i === 0) box.copy(mi.aabb);
        else box.add(mi.aabb);
      });
      const mesh = new pc.Mesh(device);
      mesh.setPositions(positions);
      mesh.setIndices(indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const instance = new pc.MeshInstance(mesh, material, node);
      instance.castShadow = true;
      instance.receiveShadow = false;
      instance.shadowCascadeMask = mask;
      instance.aabb = box;
      (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
      for (const layerId of group.layers) app.scene.layers.getLayerById(layerId)?.addShadowCasters([instance]);
      for (const { mi } of parts) mi.castShadow = false;
      made.push({ instance, layers: [...group.layers] });
    }
    if (made.length) proxies.set(id, made);
  };

  // A generate only marks its groups; the proxies are made once a frame,
  // after the batcher's own per-frame update, within a time budget (a map's
  // build and a barrage regenerate the same groups many times over). A group
  // not yet done keeps its batches casting, so shadows never go missing.
  const dirty = new Set<number>();
  const generate = internals.generate;
  internals.generate = function (groupIds?: number[]) {
    // Copied first: the engine empties its own dirty list in place.
    const ids = (groupIds ? [...groupIds] : Object.keys(this._batchGroups)).map(Number);
    generate.call(this, groupIds);
    for (const id of ids) {
      // The new batches cast until their proxy is made.
      dropProxy(id);
      dirty.add(id);
    }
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
