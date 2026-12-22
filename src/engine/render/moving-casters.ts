import * as pc from "playcanvas";
import { plainCaster } from "./shadow-proxies";
import { isShown, type PartsBatch, type ShownList } from "./shown-parts";

// Soldiers are drawn as dynamic batches, one for each material, and each batch
// cast its own shadow: 44 draws in every shadow cascade on Verdun. A batch
// spans the whole field, so every soldier went into every cascade too, though
// the nearest covers a few metres round the player: 2.4 million triangles in
// the frames that drew two cascades (Cody's M3, 2026-12-22).
//
// A shadow map only needs shapes. So the plain opaque batches of a group cast
// through one mesh that is drawn into the shadow maps and nowhere else. An
// owner's triangles (a soldier's) lie together in it, and each cascade draws
// only the owners that are shown and reach into it. The shadows are the same.
//
// The merged mesh follows the bones of all its batches, so they share one bone
// palette, sent once a frame rather than once a batch.

export const movingCasterRules = {
  // A group with fewer plain batches than this keeps its own casters.
  minBatches: 2,
  // Metres added to an owner's box: a rifle or a fallen man may reach past it.
  pad: 1.5,
};

type Batcher = {
  _batchList: PartsBatch[];
  _batchGroups: Record<number, { layers: number[] }>;
  create(instances: pc.MeshInstance[], dynamic: boolean, groupId: number): PartsBatch | null;
  generate(groupIds?: number[]): void;
  updateAll(): void;
};
type Skin = pc.SkinInstance & {
  bones: pc.GraphNode[];
  constructor: new (device: pc.GraphicsDevice, bones: pc.GraphNode[], root: pc.GraphNode) => Skin;
};
type Stretch = { owner: pc.GraphNode; part: pc.MeshInstance; from: number; count: number };
type Commands = { add(i: number, count: number, instances: number, from: number): void; update(count: number): void };
type Caster = { instance: pc.MeshInstance; sources: pc.MeshInstance[]; layers: number[] };

// Where a stream of a mesh lies in the buffer the batcher filled, in numbers.
function stream(mesh: pc.Mesh, semantic: string, components: number) {
  const element = mesh.vertexBuffer.format.elements.find((e) => e.name === semantic);
  if (!element || element.dataType !== pc.TYPE_FLOAT32 || element.numComponents !== components) return undefined;
  return { at: element.offset / 4, stride: element.stride / 4 };
}

// The batches' triangles in one mesh, each owner's in one stretch. A weapon
// taken up mid-battle makes a group's again, so its buffers are written directly.
function mergeShapes(device: pc.GraphicsDevice, sources: { mesh: pc.Mesh; list: ShownList }[]) {
  let vertices = 0,
    count = 0;
  for (const { mesh, list } of sources) {
    vertices += mesh.vertexBuffer.getNumVertices();
    count += list.all.length;
  }
  const points = new Float32Array(vertices * 4),
    indices = vertices > 65535 ? new Uint32Array(count) : new Uint16Array(count),
    pieces = new Map<pc.GraphNode, { part: pc.MeshInstance; spans: { all: ShownList["all"]; base: number; from: number; to: number }[] }>();
  let base = 0;
  for (const { mesh, list } of sources) {
    const position = stream(mesh, pc.SEMANTIC_POSITION, 3),
      bone = stream(mesh, pc.SEMANTIC_BLENDINDICES, 1);
    if (!position || !bone) return undefined;
    const from = new Float32Array(mesh.vertexBuffer.lock() as ArrayBuffer),
      n = mesh.vertexBuffer.getNumVertices();
    for (let i = 0, p = position.at, b = bone.at, o = base * 4; i < n; i++, p += position.stride, b += bone.stride, o += 4) {
      points[o] = from[p];
      points[o + 1] = from[p + 1];
      points[o + 2] = from[p + 2];
      points[o + 3] = from[b];
    }
    for (const o of list.owned) {
      let piece = pieces.get(o.owner);
      if (!piece) pieces.set(o.owner, (piece = { part: o.part, spans: [] }));
      for (let i = 0; i < o.from.length; i++) piece.spans.push({ all: list.all, base, from: o.from[i], to: o.to[i] });
    }
    base += n;
  }
  const stretches: Stretch[] = [];
  let k = 0;
  for (const [owner, { part, spans }] of pieces) {
    const from = k;
    for (const { all, base, from: a, to } of spans) for (let i = a; i < to; i++) indices[k++] = all[i] + base;
    stretches.push({ owner, part, from, count: k - from });
  }
  const mesh = new pc.Mesh(device),
    format = new pc.VertexFormat(device, [
      { semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_BLENDINDICES, components: 1, type: pc.TYPE_FLOAT32 },
    ]);
  mesh.vertexBuffer = new pc.VertexBuffer(device, format, vertices, { data: points.buffer });
  mesh.indexBuffer[0] = new pc.IndexBuffer(
    device,
    indices instanceof Uint32Array ? pc.INDEXFORMAT_UINT32 : pc.INDEXFORMAT_UINT16,
    count,
    pc.BUFFER_STATIC,
    indices.buffer,
  );
  mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count, indexed: true };
  return { mesh, stretches };
}

// `lists` are those of installShownParts, for the same groups. All parts of an
// owner share the box of the first, as the batches' own culling has it.
export function installMovingCasters(app: pc.AppBase, groups: number[], lists: WeakMap<PartsBatch, ShownList>) {
  const batcher = app.batcher as unknown as Batcher,
    { create, generate, updateAll } = batcher,
    device = app.graphicsDevice,
    node = new pc.GraphNode("moving shadows"),
    material = new pc.StandardMaterial(),
    casters = new Map<number, Caster>(),
    // Bones of the batches made so far in a group that is being generated.
    bones = new Map<number, number>(),
    pending = new Set<number>(),
    box = new pc.BoundingBox(),
    pad = new pc.Vec3(movingCasterRules.pad, movingCasterRules.pad, movingCasterRules.pad);
  material.update();

  const drop = (id: number) => {
    const caster = casters.get(id);
    if (!caster) return;
    casters.delete(id);
    for (const layer of caster.layers) app.scene.layers.getLayerById(layer)?.removeShadowCasters([caster.instance]);
    // The palette is the batches' own, and goes with them.
    caster.instance.skinInstance = null as unknown as pc.SkinInstance;
    caster.instance.destroy();
  };

  const build = (id: number) => {
    const sources: { mesh: pc.Mesh; list: ShownList; instance: pc.MeshInstance }[] = [];
    for (const batch of batcher._batchList) {
      const instance = batch.meshInstance,
        list = lists.get(batch);
      if (batch.batchGroupId !== id || !instance?.mesh || !list || instance.flipFacesFactor !== 1) continue;
      if (instance.material!.cull === pc.CULLFACE_BACK && plainCaster(instance)) sources.push({ mesh: instance.mesh, list, instance });
    }
    const first = sources[0]?.instance;
    if (sources.length < movingCasterRules.minBatches || sources.some((s) => s.instance.shadowCascadeMask !== first.shadowCascadeMask))
      return;
    const merged = mergeShapes(device, sources);
    if (!merged) return;
    const instance = new pc.MeshInstance(merged.mesh, material, node),
      { stretches } = merged;
    instance.batching = true;
    instance.skinInstance = first.skinInstance;
    instance.castShadow = true;
    instance.receiveShadow = false;
    instance.shadowCascadeMask = first.shadowCascadeMask;
    (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
    // Asked as a shadow camera, already aimed for this frame, picks its casters.
    instance.isVisibleFunc = (camera: pc.Camera) => {
      const commands = (instance as unknown as { setMultiDraw(c: { camera: pc.Camera }, most: number): Commands }).setMultiDraw(
        { camera },
        stretches.length,
      );
      let n = 0,
        from = 0,
        to = 0;
      const flush = () => {
        if (to > from) commands.add(n++, to - from, 1, from);
      };
      for (const s of stretches) {
        if (!isShown(s.owner)) continue;
        box.center.copy(s.part.aabb.center);
        box.halfExtents.add2(s.part.aabb.halfExtents, pad);
        if (!(camera.frustum as unknown as { containsAabb(b: pc.BoundingBox): boolean }).containsAabb(box)) continue;
        // Neighbours in the mesh go out as one draw.
        if (s.from !== to) {
          flush();
          from = s.from;
        }
        to = s.from + s.count;
      }
      flush();
      commands.update(n);
      return n > 0;
    };
    const layers = [...batcher._batchGroups[id].layers];
    for (const layer of layers) app.scene.layers.getLayerById(layer)?.addShadowCasters([instance]);
    for (const s of sources) s.instance.castShadow = false;
    casters.set(id, { instance, sources: sources.map((s) => s.instance), layers });
  };

  // Numbers a batch's bones after those of the group's batches before it.
  batcher.create = function (instances, dynamic, groupId) {
    const base = bones.get(groupId);
    if (base === undefined || !dynamic) return create.call(this, instances, dynamic, groupId);
    bones.set(groupId, base + instances.length);
    const proto = pc.Mesh.prototype,
      set = proto.setVertexStream;
    proto.setVertexStream = function (...[semantic, data, ...rest]: Parameters<typeof set>) {
      if (semantic === pc.SEMANTIC_BLENDINDICES) for (let i = 0; i < data.length; i++) (data as Float32Array)[i] += base;
      return set.call(this, semantic, data, ...rest);
    };
    try {
      return create.call(this, instances, dynamic, groupId);
    } finally {
      proto.setVertexStream = set;
    }
  };

  batcher.generate = function (groupIds) {
    const ids = (groupIds ? [...groupIds] : Object.keys(this._batchGroups)).map(Number).filter((id) => groups.includes(id));
    for (const id of ids) {
      drop(id);
      bones.set(id, 0);
    }
    generate.call(this, groupIds);
    for (const id of ids) {
      bones.delete(id);
      const drawn = this._batchList.flatMap((b) => (b.batchGroupId === id && b.meshInstance ? [b.meshInstance] : [])),
        all = drawn.flatMap((m) => (m.skinInstance as Skin).bones);
      if (!drawn.length) continue;
      const own = drawn.map((m) => m.skinInstance as Skin),
        shared = new own[0].constructor(device as pc.GraphicsDevice, all, app.root);
      for (const m of drawn) m.skinInstance = shared;
      for (const skin of own) skin.destroy();
      pending.add(id);
    }
  };

  batcher.updateAll = function () {
    updateAll.call(this);
    // One group a frame. Until its turn, its batches cast for themselves.
    for (const id of pending) {
      pending.delete(id);
      build(id);
      break;
    }
    for (const { instance, sources } of casters.values()) {
      // As far as the batches reached, so a cascade is as deep as before.
      const reach = instance.aabb;
      reach.copy(sources[0].aabb);
      for (let i = 1; i < sources.length; i++) reach.add(sources[i].aabb);
      instance.aabb = reach;
    }
  };
}
