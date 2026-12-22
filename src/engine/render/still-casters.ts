import * as pc from "playcanvas";

// Scenery that stands still cast its shadows as one draw for each 32 m block of
// ground and each cell of scenery, in every cascade: about 135 of the 250 to
// 290 draws of a far cascade on Verdun. None of them needs a material, only a
// shape, so the shapes lie together in a few large buffers here. A buffer is
// one draw a cascade, of the stretches of triangles that reach into it. Each
// shape is still left out on its own, so the same triangles are drawn as before.
//
// A shape that changes (a shell digs the ground, a wall comes down) rewrites
// only its own stretch.

export const stillCasterRules = {
  // Corners (3 MB) and triangle corners (2 MB) in one buffer; a larger shape gets its own.
  vertices: 262144,
  indices: 524288,
};

export type StillShape = {
  /** World-space corners and triangles, and the box round them. */
  set(positions: Float32Array, indices: ArrayLike<number>, box: pc.BoundingBox): void;
  /** Other triangles of the same corners: at most as many as before. */
  trim(indices: ArrayLike<number>, count: number): void;
  remove(): void;
};
export type StillLook = { cull: number; cascades: number; layers: readonly number[] };

type Commands = { add(i: number, count: number, instances: number, from: number): void; update(count: number): void };
type Span = { from: number; size: number };
type Slot = { page: Page; vertices: Span; indices: Span; count: number; box: pc.BoundingBox };
type Page = {
  look: StillLook;
  instance: pc.MeshInstance;
  corners: Float32Array;
  triangles: Uint32Array;
  freeVertices: Span[];
  freeIndices: Span[];
  // In the order of their triangles, so that neighbours go out as one stretch.
  slots: Slot[];
};

// The first free span with room, cut to size.
function take(free: Span[], size: number): Span | undefined {
  const at = free.findIndex((s) => s.size >= size);
  if (at < 0) return undefined;
  const span = free[at],
    taken = { from: span.from, size };
  if (span.size === size) free.splice(at, 1);
  else free[at] = { from: span.from + size, size: span.size - size };
  return taken;
}
function give(free: Span[], span: Span) {
  if (!span.size) return;
  let at = free.findIndex((s) => s.from > span.from);
  if (at < 0) at = free.length;
  free.splice(at, 0, { ...span });
  for (let i = Math.min(at + 1, free.length - 1); i > 0 && i >= at; i--)
    if (free[i - 1].from + free[i - 1].size === free[i].from) {
      free[i - 1].size += free[i].size;
      free.splice(i, 1);
    }
}

export class StillCasters {
  private pages: Page[] = [];
  private materials = new Map<number, pc.StandardMaterial>();
  private node = new pc.GraphNode("still shadows");
  constructor(
    private app: pc.AppBase,
    private rules = stillCasterRules,
  ) {}

  get size() {
    return this.pages.length;
  }

  add(look: StillLook): StillShape {
    let slot: Slot | undefined;
    const drop = () => {
      if (slot) this.free(slot);
      slot = undefined;
    };
    return {
      set: (positions, indices, box) => {
        const vertices = positions.length / 3;
        if (slot && (slot.vertices.size !== vertices || slot.indices.size !== indices.length)) drop();
        if (!vertices || !indices.length) return drop();
        slot ??= this.room(look, vertices, indices.length);
        const { page } = slot;
        page.corners.set(positions, slot.vertices.from * 3);
        page.instance.mesh!.vertexBuffer.unlock(slot.vertices.from * 12, vertices * 12);
        slot.box.copy(box);
        write(slot, indices, indices.length);
      },
      trim: (indices, count) => {
        if (slot) write(slot, indices, Math.min(count, slot.indices.size));
      },
      remove: drop,
    };
  }

  private room(look: StillLook, vertices: number, indices: number): Slot {
    for (const page of this.pages) {
      const own = page.look;
      if (own.cull !== look.cull || own.cascades !== look.cascades || own.layers.join() !== look.layers.join()) continue;
      const slot = this.fit(page, vertices, indices);
      if (slot) return slot;
    }
    const page = this.page(look, Math.max(vertices, this.rules.vertices), Math.max(indices, this.rules.indices));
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
    const slot = { page, vertices: v, indices: i, count: 0, box: new pc.BoundingBox() },
      at = page.slots.findIndex((s) => s.indices.from > i.from);
    page.slots.splice(at < 0 ? page.slots.length : at, 0, slot);
    return slot;
  }

  private free(slot: Slot) {
    const { page } = slot;
    page.slots.splice(page.slots.indexOf(slot), 1);
    give(page.freeVertices, slot.vertices);
    give(page.freeIndices, slot.indices);
    if (page.slots.length) return;
    this.pages.splice(this.pages.indexOf(page), 1);
    for (const id of page.look.layers) this.app.scene.layers.getLayerById(id)?.removeShadowCasters([page.instance]);
    page.instance.destroy();
  }

  private material(cull: number) {
    let material = this.materials.get(cull);
    if (!material) {
      this.materials.set(cull, (material = new pc.StandardMaterial()));
      material.cull = cull;
      material.update();
    }
    return material;
  }

  private page(look: StillLook, vertices: number, indices: number): Page {
    const device = this.app.graphicsDevice,
      mesh = new pc.Mesh(device),
      corners = new Float32Array(vertices * 3),
      triangles = new Uint32Array(indices),
      format = new pc.VertexFormat(device, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }]);
    mesh.vertexBuffer = new pc.VertexBuffer(device, format, vertices, { data: corners.buffer });
    mesh.indexBuffer[0] = new pc.IndexBuffer(device, pc.INDEXFORMAT_UINT32, indices, pc.BUFFER_STATIC, triangles.buffer);
    mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: indices, indexed: true };
    const instance = new pc.MeshInstance(mesh, this.material(look.cull), this.node),
      page: Page = {
        look,
        instance,
        corners,
        triangles,
        freeVertices: [{ from: 0, size: vertices }],
        freeIndices: [{ from: 0, size: indices }],
        slots: [],
      };
    instance.castShadow = true;
    instance.receiveShadow = false;
    instance.shadowCascadeMask = look.cascades;
    (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
    instance.isVisibleFunc = (camera: pc.Camera) => reaches(page, camera);
    for (const id of look.layers) this.app.scene.layers.getLayerById(id)?.addShadowCasters([instance]);
    this.pages.push(page);
    return page;
  }
}

function write(slot: Slot, indices: ArrayLike<number>, count: number) {
  const { page, vertices } = slot,
    at = slot.indices.from;
  slot.count = count;
  for (let i = 0; i < count; i++) page.triangles[at + i] = indices[i] + vertices.from;
  if (count) page.instance.mesh!.indexBuffer[0].unlock(at * 4, count * 4);
}

// Asked as a shadow camera, already aimed for this frame, picks its casters.
// The camera is then as deep as the picked shapes' boxes, as when each cast alone.
function reaches({ instance, slots }: Page, camera: pc.Camera) {
  const commands = (instance as unknown as { setMultiDraw(c: { camera: pc.Camera }, most: number): Commands }).setMultiDraw(
      { camera },
      // In steps, so a new shape rarely means new lists.
      Math.ceil(slots.length / 64) * 64,
    ),
    frustum = camera.frustum as unknown as { containsAabb(b: pc.BoundingBox): boolean },
    reach = instance.aabb;
  let n = 0,
    from = 0,
    to = 0,
    any = false;
  for (const { box, count, indices } of slots) {
    if (!count || !frustum.containsAabb(box)) continue;
    if (any) reach.add(box);
    else reach.copy(box);
    any = true;
    if (indices.from !== to) {
      if (to > from) commands.add(n++, to - from, 1, from);
      from = indices.from;
    }
    to = indices.from + count;
  }
  if (to > from) commands.add(n++, to - from, 1, from);
  commands.update(n);
  return any;
}
