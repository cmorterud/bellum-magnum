import * as pc from "playcanvas";
import { plainCaster } from "./shadow-proxies";
import { isShown, type PartsBatch, type Placed, type ShownList } from "./shown-parts";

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
//
// A part with a plainer model for afar casts through that one: half of a
// soldier's 5,000 triangles were his rounded knees, elbows and shoulders.
//
// New batches (a man takes up another weapon or kit) need a new merged mesh:
// some 20 MB for all bodies, a stall of its own if made at once. So it is made
// in pieces of a few owners each, one a frame, and the batches cast for
// themselves until the last is ready.

export const movingCasterRules = {
  // A group with fewer plain batches than this keeps its own casters.
  minBatches: 2,
  // Corners (three a triangle) in one piece of a merged mesh, or one owner's if more.
  piece: 200000,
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
type Caster = { instances: pc.MeshInstance[]; sources: pc.MeshInstance[]; layers: number[]; resting: boolean };
type Source = { mesh: pc.Mesh; list: ShownList; instance: pc.MeshInstance };
type Owner = { owner: pc.GraphNode; part: pc.MeshInstance; count: number; spans: { source: Source; placed: Placed }[] };
/** The mesh a part casts through instead of its own, if it has one. */
export type Plainer = (part: pc.MeshInstance) => pc.Mesh | undefined;

// Where a stream of a mesh lies in the buffer the batcher filled, in numbers.
export function stream(mesh: pc.Mesh, semantic: string, components: number) {
  const element = mesh.vertexBuffer.format.elements.find((e) => e.name === semantic);
  if (!element || element.dataType !== pc.TYPE_FLOAT32 || element.numComponents !== components) return undefined;
  return { at: element.offset / 4, stride: element.stride / 4 };
}

// Everyone in these batches, in groups small enough for one piece each.
function piecesOf(sources: Source[]) {
  const owners = new Map<pc.GraphNode, Owner>();
  for (const source of sources)
    for (const o of source.list.owned) {
      let owner = owners.get(o.owner);
      if (!owner) owners.set(o.owner, (owner = { owner: o.owner, part: o.part, count: 0, spans: [] }));
      owner.count += o.count;
      for (const placed of o.parts) owner.spans.push({ source, placed });
    }
  const pieces: Owner[][] = [];
  let room = 0;
  for (const owner of owners.values()) {
    if (owner.count > room) {
      pieces.push([]);
      room = movingCasterRules.piece;
    }
    pieces[pieces.length - 1].push(owner);
    room -= owner.count;
  }
  return pieces;
}

type Shape = { points: number[]; indices: number[] };

// One piece: these owners' triangles, each owner's in one stretch. Its buffers
// are written directly, which is several times faster than through pc.Mesh.
function mergeShapes(device: pc.GraphicsDevice, owners: Owner[], plainShape: (part: pc.MeshInstance) => Shape | undefined) {
  const stretches: Stretch[] = [];
  let vertices = 0,
    count = 0;
  const spans = owners.flatMap(({ owner, part, spans }) => {
    const start = count,
      own = spans.map(({ source, placed: { part, from, to } }) => {
        // A part's vertices lie together.
        const { all } = source.list;
        let first = Number.POSITIVE_INFINITY,
          last = -1;
        for (let i = from; i < to; i++) {
          if (all[i] < first) first = all[i];
          if (all[i] > last) last = all[i];
        }
        const plain = to > from ? plainShape(part) : undefined,
          n = plain ? plain.points.length / 3 : Math.max(0, last - first + 1);
        vertices += n;
        count += plain ? plain.indices.length : to - from;
        return { source, from, to, first, plain, vertices: n };
      });
    stretches.push({ owner, part, from: start, count: count - start });
    return own;
  });
  const points = new Float32Array(vertices * 4),
    indices = vertices > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let base = 0,
    k = 0;
  for (const { source, from, to, first, plain, vertices: n } of spans) {
    const position = stream(source.mesh, pc.SEMANTIC_POSITION, 3)!,
      bone = stream(source.mesh, pc.SEMANTIC_BLENDINDICES, 1)!,
      read = new Float32Array(source.mesh.vertexBuffer.lock() as ArrayBuffer),
      { all } = source.list;
    let p = position.at + first * position.stride,
      b = bone.at + first * bone.stride,
      o = base * 4;
    if (plain) {
      // In the part's own space, like the batch's: so it hangs on the same bone.
      for (let i = 0; i < n; i++, o += 4) {
        points[o] = plain.points[i * 3];
        points[o + 1] = plain.points[i * 3 + 1];
        points[o + 2] = plain.points[i * 3 + 2];
        points[o + 3] = read[b];
      }
      for (const index of plain.indices) indices[k++] = index + base;
    } else {
      for (let i = 0; i < n; i++, p += position.stride, b += bone.stride, o += 4) {
        points[o] = read[p];
        points[o + 1] = read[p + 1];
        points[o + 2] = read[p + 2];
        points[o + 3] = read[b];
      }
      for (let i = from; i < to; i++) indices[k++] = all[i] - first + base;
    }
    base += n;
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
export function installMovingCasters(app: pc.AppBase, groups: number[], lists: WeakMap<PartsBatch, ShownList>, plainer?: Plainer) {
  const batcher = app.batcher as unknown as Batcher,
    { create, generate, updateAll } = batcher,
    device = app.graphicsDevice,
    node = new pc.GraphNode("moving shadows"),
    material = new pc.StandardMaterial(),
    casters = new Map<number, Caster>(),
    // Bones of the batches made so far in a group that is being generated.
    bones = new Map<number, number>(),
    // Groups with new batches, and what is made so far of the one in hand.
    pending = new Set<number>(),
    known = new Set<number>(),
    box = new pc.BoundingBox(),
    pad = new pc.Vec3(movingCasterRules.pad, movingCasterRules.pad, movingCasterRules.pad);
  material.update();

  // Read once: a whole army shares a few dozen of them.
  const shapes = new WeakMap<pc.Mesh, Shape>();
  const plainShape = (part: pc.MeshInstance) => {
    const mesh = plainer?.(part);
    if (!mesh || mesh.primitive[0].count >= part.mesh!.primitive[0].count) return undefined;
    let shape = shapes.get(mesh);
    if (!shape) {
      shapes.set(mesh, (shape = { points: [], indices: [] }));
      mesh.getPositions(shape.points);
      mesh.getIndices(shape.indices);
    }
    return shape;
  };

  let work: { id: number; sources: Source[]; pieces: Owner[][]; made: pc.MeshInstance[] } | undefined;

  const discard = (instances: pc.MeshInstance[]) => {
    for (const instance of instances) {
      // The palette is the batches' own, and goes with them.
      instance.skinInstance = null as unknown as pc.SkinInstance;
      instance.destroy();
    }
  };
  const drop = (id: number) => {
    if (work?.id === id) {
      discard(work.made);
      work = undefined;
    }
    const caster = casters.get(id);
    if (!caster) return;
    casters.delete(id);
    for (const layer of caster.layers) app.scene.layers.getLayerById(layer)?.removeShadowCasters(caster.instances);
    discard(caster.instances);
  };

  // The batches of a group that can cast together, if enough of them do.
  const sourcesOf = (id: number) => {
    const sources: Source[] = [];
    for (const batch of batcher._batchList) {
      const instance = batch.meshInstance,
        list = lists.get(batch);
      if (batch.batchGroupId !== id || !instance?.mesh || !list || instance.flipFacesFactor !== 1) continue;
      if (instance.material!.cull !== pc.CULLFACE_BACK || !plainCaster(instance)) continue;
      if (stream(instance.mesh, pc.SEMANTIC_POSITION, 3) && stream(instance.mesh, pc.SEMANTIC_BLENDINDICES, 1))
        sources.push({ mesh: instance.mesh, list, instance });
    }
    const alike = sources.every((s) => s.instance.shadowCascadeMask === sources[0].instance.shadowCascadeMask);
    return alike && sources.length >= movingCasterRules.minBatches ? sources : [];
  };

  const make = (owners: Owner[], like: pc.MeshInstance) => {
    const { mesh, stretches } = mergeShapes(device, owners, plainShape),
      instance = new pc.MeshInstance(mesh, material, node);
    instance.batching = true;
    instance.skinInstance = like.skinInstance;
    instance.castShadow = true;
    instance.receiveShadow = false;
    instance.shadowCascadeMask = like.shadowCascadeMask;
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
    return instance;
  };

  // The next piece of work, or all of a group's the first time: that is while
  // the map loads. True once the group is done.
  const advance = (id: number) => {
    if (work?.id !== id) {
      const sources = sourcesOf(id);
      if (!sources.length) return true;
      work = { id, sources, pieces: piecesOf(sources), made: [] };
    }
    const { sources, pieces, made } = work;
    do made.push(make(pieces[made.length], sources[0].instance));
    while (made.length < pieces.length && !known.has(id));
    if (made.length < pieces.length) return false;
    known.add(id);
    const layers = [...batcher._batchGroups[id].layers];
    for (const layer of layers) app.scene.layers.getLayerById(layer)?.addShadowCasters(made);
    casters.set(id, { instances: made, sources: sources.map((s) => s.instance), layers, resting: false });
    work = undefined;
    return true;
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
    for (const caster of casters.values()) {
      if (caster.resting) continue;
      // Both cast for one frame, to the same shadow, so the batches' own shadow
      // shaders are ready by the time they next have to cast for themselves.
      for (const source of caster.sources) source.castShadow = false;
      caster.resting = true;
    }
    for (const id of pending) {
      const first = !known.has(id);
      if (advance(id)) pending.delete(id);
      if (!first) break;
    }
    for (const { instances, sources } of casters.values()) {
      // As far as the batches reached, so a cascade is as deep as before.
      const reach = instances[0].aabb;
      reach.copy(sources[0].aabb);
      for (let i = 1; i < sources.length; i++) reach.add(sources[i].aabb);
      const shown = sources.some((s) => s.visible);
      for (const instance of instances) {
        instance.aabb = reach;
        instance.visible = shown;
      }
    }
  };
}
