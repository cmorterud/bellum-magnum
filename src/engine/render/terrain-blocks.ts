import { leaveOnCard, sendPart } from "./card-only";
import { DistantBlock, distantBlockRules } from "./distant-block";
import { destroyBuffer, giveBack } from "./give-back";
import { described, pack, packs } from "./packed-corners";
import * as pc from "playcanvas";
import { give, type Span, take } from "./spans";
import type { StillCasters, StillShape } from "./still-casters";

// The ground is built, reshaped and collided in 8 m patches, but drawing one
// mesh per patch made the ground the largest single source of draw calls:
// on Spring Offensive some 630 of 1,900 camera draws and about 1,000 shadow
// casters (2026-12-05 profile). The patches are drawn here merged into 32 m
// blocks of 4 x 4 patches instead.
//
// Under shelling a patch or two changes in nearly every second frame, and a
// block is up to 3 MB. So each patch has a stretch of its own in the block's
// buffers, and a change writes and sends only that stretch. A patch that needs
// more corners (a crater is cut finer) takes a free stretch; when none is
// large enough, the block is laid out again with room to spare. That is up to
// 15 ms of copying (T4, 2026-12-28), so in battle it goes into new buffers a few
// patches a frame, and the old ones are drawn until then.

export const terrainBlockPatches = 4;

export const terrainBlockRules = {
  // Corners to spare when a block is laid out for the second time, as a share
  // of those in use and as a number. The first layout has none: most blocks
  // are never shelled.
  spare: 0.25,
  spareVertices: 4096,
  // Patches copied a frame when a block is laid out again in battle.
  layPatches: 4,
  // Times a block is begun again because more of it changed, before it is laid out in one go.
  begins: 3,
};

export interface TerrainPatchArrays {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  uvs: ArrayLike<number>;
  tangents?: ArrayLike<number>;
  colors: ArrayLike<number>;
  indices: ArrayLike<number>;
  /** Of all its arrays, and of its triangles alone (patchStamp, mesh-math.ts): alike, they are taken for the same without a look. */
  stamp?: readonly [all: number, triangles: number];
}

type Patch = {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  tangents?: Float32Array;
  colors: Float32Array;
  indices: Uint16Array | Uint32Array;
  box: pc.BoundingBox;
  /** Nothing but the block reads these arrays. */
  own: boolean;
  stamp?: TerrainPatchArrays["stamp"];
};

const streams = [
  ["positions", pc.SEMANTIC_POSITION, 3],
  ["normals", pc.SEMANTIC_NORMAL, 3],
  ["uvs", pc.SEMANTIC_TEXCOORD0, 2],
  ["tangents", pc.SEMANTIC_TANGENT, 4],
  ["colors", pc.SEMANTIC_COLOR, 4],
] as const;

const kept = (name: string, numComponents: number) =>
  described({ name, numComponents, dataType: pc.TYPE_FLOAT32, normalize: false }, packs(name));
const floats = (values: ArrayLike<number>) => (values instanceof Float32Array ? values : Float32Array.from(values));

export function terrainBlockKey(patchKey: string) {
  const [x, z] = patchKey.split(",").map(Number);
  return `${Math.floor(x / terrainBlockPatches)},${Math.floor(z / terrainBlockPatches)}`;
}

// Kept as typed arrays: writing a patch is then a block move, where plain
// arrays convert number by number. Arrays that already are Float32 are kept as
// they come: don't write to them after.
function typed(arrays: TerrainPatchArrays, own: boolean): Patch {
  const positions = floats(arrays.positions),
    low = new pc.Vec3(Infinity, Infinity, Infinity),
    high = new pc.Vec3(-Infinity, -Infinity, -Infinity),
    at = new pc.Vec3();
  for (let i = 0; i < positions.length; i += 3) {
    at.set(positions[i], positions[i + 1], positions[i + 2]);
    low.min(at);
    high.max(at);
  }
  const box = new pc.BoundingBox();
  box.setMinMax(low, high);
  return {
    positions,
    normals: floats(arrays.normals),
    uvs: floats(arrays.uvs),
    tangents: arrays.tangents && floats(arrays.tangents),
    colors: floats(arrays.colors),
    indices: positions.length / 3 > 0xffff ? Uint32Array.from(arrays.indices) : Uint16Array.from(arrays.indices),
    box,
    own,
    stamp: arrays.stamp,
  };
}

function drop(patch: Patch) {
  giveBack(patch.indices);
  if (patch.own) for (const [name] of streams) giveBack(patch[name]);
}

function same(a?: ArrayLike<number>, b?: ArrayLike<number>) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
class TerrainBlock {
  readonly mesh: pc.Mesh;
  readonly parts = new Map<string, Patch>();
  shape?: StillShape;
  private stretches = new Map<string, Span>();
  private free: Span[] = [];
  private changed = new Set<string>();
  // Which corners the triangles join is to be written again too.
  private rejoin = false;
  /** Its shadow still has the shape of the buffers before these. */
  owesShadow = false;
  /** Its look from far off, where the ground has one. */
  readonly distant?: DistantBlock;
  constructor(
    private device: pc.GraphicsDevice,
    readonly entity: pc.Entity,
    distant = false,
  ) {
    this.mesh = new pc.Mesh(device);
    if (distant) this.distant = new DistantBlock(device);
  }
  /** Brings its distant look up to date, some patches at a time in battle. */
  thin(limit?: number) {
    return this.distant!.make(this.mesh, this.parts, (key) => this.stretches.get(key)!.from, limit);
  }
  /** Draws its distant look, or all of it; also all of it while the other is not ready. */
  show(far: boolean) {
    const instance = this.entity.render?.meshInstances[0];
    if (instance) instance.mesh = far && this.distant?.ready ? this.distant.mesh : this.mesh;
  }
  get far() {
    return !!this.distant && this.entity.render?.meshInstances[0]?.mesh === this.distant.mesh;
  }

  /** Keeps a patch's new arrays for flush(). False when nothing about it changed. */
  set(key: string, arrays: TerrainPatchArrays, own: boolean) {
    const patch = typed(arrays, own),
      old = this.parts.get(key),
      stamped = !!old?.stamp && !!patch.stamp,
      joined = !!old && (stamped ? old.stamp![1] === patch.stamp![1] : same(old.indices, patch.indices)),
      alike = joined && (stamped ? old.stamp![0] === patch.stamp![0] : streams.every(([name]) => same(old[name], patch[name])));
    if (old && alike) {
      drop(patch);
      return false;
    }
    if (old) drop(old);
    this.parts.set(key, patch);
    this.changed.add(key);
    // Its old corners stay where they are, and drawn, until flush().
    this.distant?.changed(key);
    this.rejoin ||= !joined;
    this.giveUp();
    return true;
  }

  // New buffers in the making, and how often they were begun.
  private laying?: Generator<void, void>;
  private begun = 0;

  /**
   * Brings the buffers up to date. "new" when they are new ones, "making" when
   * those take more frames (`sliced`): the block then shows its old ground.
   */
  flush(sliced = false): "same" | "new" | "making" {
    if (!this.laying) {
      if (this.settle()) {
        this.surround();
        this.rewrite();
        this.settled();
        return "same";
      }
      this.laying = this.layOut();
      this.begun++;
    }
    const whole = !sliced || this.begun > terrainBlockRules.begins || !this.mesh.vertexBuffer;
    let done = this.laying.next().done;
    while (whole && !done) done = this.laying.next().done;
    if (!done) return "making";
    this.surround();
    this.settled();
    return "new";
  }
  /** Lets go of new buffers not yet in use. */
  giveUp() {
    this.laying?.return();
    this.laying = undefined;
  }
  private settled() {
    this.laying = undefined;
    this.begun = 0;
    this.changed.clear();
    this.rejoin = false;
  }

  // Finds each changed patch a stretch of its size; false when the buffers must be new.
  private settle() {
    const buffer = this.mesh.vertexBuffer as pc.VertexBuffer | null;
    if (!buffer || buffer.format.elements.length !== this.streams().length) return false;
    for (const key of this.changed) {
      const size = corners(this.parts.get(key)!),
        old = this.stretches.get(key);
      if (old?.size === size) continue;
      if (old) give(this.free, old);
      this.stretches.delete(key);
      const span = take(this.free, size);
      if (!span) return false;
      this.stretches.set(key, span);
      this.rejoin = true;
    }
    return !this.rejoin || this.joins() <= this.mesh.indexBuffer[0]!.numIndices;
  }

  private rewrite() {
    const buffer = this.mesh.vertexBuffer;
    for (const key of this.changed) {
      const patch = this.parts.get(key)!,
        { from } = this.stretches.get(key)!;
      for (const { stream, at } of this.places(buffer, patch, from)) sendPart(buffer, at, stream);
      if (!this.owesShadow) this.shape?.move(from, patch.positions, this.mesh.aabb);
    }
    if (!this.owesShadow) this.divide();
    if (!this.rejoin) return;
    const indices = this.mesh.indexBuffer[0]!,
      list = this.join();
    // Parts of a buffer go out in whole words.
    indices.unlock(0, Math.min(indices.numBytes, (list.byteLength + 3) & ~3));
    if (!this.owesShadow) this.shape?.trim(list, list.length);
  }

  // Into buffers of its own; the block changes over to them at the end.
  private *layOut(): Generator<void, void> {
    const again = !!this.mesh.vertexBuffer,
      used = [...this.parts.values()].reduce((sum, patch) => sum + corners(patch), 0),
      { spare, spareVertices, layPatches } = terrainBlockRules,
      room = again ? Math.ceil(used * (1 + spare)) + spareVertices : used,
      // Two triangles to four corners, as the ground is cut, unless the patches have more.
      indexRoom = again ? Math.max(this.joins(), Math.ceil(room * 1.5)) : this.joins();
    const format = new pc.VertexFormat(
        this.device,
        this.streams().map(([, semantic, components]) => kept(semantic, components)),
        room,
      ),
      buffer = new pc.VertexBuffer(this.device, format, room),
      stretches = new Map<string, Span>();
    let from = 0,
      laid = 0,
      whole = false;
    try {
      for (const key of [...this.parts.keys()].sort()) {
        if (laid && laid % layPatches === 0) yield;
        laid++;
        const size = corners(this.parts.get(key)!);
        stretches.set(key, { from, size });
        this.fill(buffer, buffer.lock() as ArrayBuffer, key, from);
        from += size;
      }
      yield;
      whole = true;
    } finally {
      if (!whole) destroyBuffer(buffer);
    }
    destroyBuffer(this.mesh.vertexBuffer);
    destroyBuffer(this.mesh.indexBuffer[0]);
    this.mesh.vertexBuffer = buffer;
    this.mesh.indexBuffer[0] = new pc.IndexBuffer(
      this.device,
      room > 0xffff ? pc.INDEXFORMAT_UINT32 : pc.INDEXFORMAT_UINT16,
      indexRoom,
      pc.BUFFER_STATIC,
    );
    this.stretches = stretches;
    this.free = room > from ? [{ from, size: room - from }] : [];
    this.join();
    this.mesh.vertexBuffer.unlock();
    this.mesh.indexBuffer[0]!.unlock();
  }

  /**
   * Gives the shape that casts the block's shadow all of its corners, spare ones too. Then the
   * page's copy of them goes: the patches' own arrays say the same.
   */
  cast() {
    this.owesShadow = false;
    const buffer = this.mesh.vertexBuffer,
      indices = this.mesh.indexBuffer[0]!;
    this.shape?.set(
      new Float32Array(buffer.lock() as ArrayBuffer, 0, buffer.numVertices * 3),
      this.joinRoom(),
      this.mesh.aabb,
      Math.min(this.mesh.primitive[0].count, indices.numIndices),
    );
    this.divide();
    const { stretches } = this;
    leaveOnCard(buffer, (memory) => {
      for (const [key, { from, size }] of stretches) this.fill(buffer, memory, key, from, size);
    });
  }

  // Each patch casts by itself, in the order join() writes their triangles.
  private divide() {
    this.shape?.divide(
      [...this.parts.keys()].sort().map((key) => {
        const { indices, box } = this.parts.get(key)!;
        return { count: indices.length, box };
      }),
    );
  }

  // Tangents only when every patch has them.
  private streams() {
    const tangents = [...this.parts.values()].every((patch) => patch.tangents);
    return streams.filter(([name]) => tangents || name !== "tangents");
  }

  // Each of a patch's arrays as the buffer has it, and the byte it begins at.
  private places(buffer: pc.VertexBuffer, patch: Patch, from: number, most = 1) {
    return buffer.format.elements.map(({ name, offset, stride, dataType }) => {
      const [stream, , components] = streams.find(([, semantic]) => semantic === name)!,
        all = patch[stream]!,
        numbers = most < 1 ? all.subarray(0, all.length * most) : all,
        at = offset + from * stride;
      if (dataType === pc.TYPE_FLOAT32) return { stream: numbers, at };
      const packed = new Uint8Array((numbers.length / components) * stride);
      pack(name, numbers, components, packed.buffer, 0);
      return { stream: packed, at };
    });
  }

  /** `size`: the corners there is room for, where a patch may have changed since. */
  private fill(buffer: pc.VertexBuffer, memory: ArrayBuffer, key: string, from: number, size?: number) {
    const patch = this.parts.get(key)!,
      most = size === undefined ? 1 : Math.min(1, size / corners(patch));
    for (const { stream, at } of this.places(buffer, patch, from, most))
      new Uint8Array(memory).set(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength), at);
  }

  private joins() {
    let n = 0;
    for (const patch of this.parts.values()) n += patch.indices.length;
    return n;
  }

  private joinRoom() {
    const buffer = this.mesh.indexBuffer[0]!,
      memory = buffer.lock() as ArrayBuffer;
    return buffer.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(memory) : new Uint16Array(memory);
  }

  // Writes every patch's triangles one after another, in key order, so that a
  // rebuild of the same patches draws them in the same order.
  private join() {
    const list = this.joinRoom();
    let n = 0;
    for (const key of [...this.parts.keys()].sort()) {
      const { indices } = this.parts.get(key)!,
        { from } = this.stretches.get(key)!;
      for (let i = 0; i < indices.length; i++) list[n++] = indices[i] + from;
    }
    this.mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: n, indexed: true };
    return list.subarray(0, n);
  }

  private surround() {
    const low = new pc.Vec3(Infinity, Infinity, Infinity),
      high = new pc.Vec3(-Infinity, -Infinity, -Infinity);
    for (const patch of this.parts.values()) {
      low.min(patch.box.getMin());
      high.max(patch.box.getMax());
    }
    const box = new pc.BoundingBox();
    box.setMinMax(low, high);
    this.mesh.aabb = box;
  }
}

const corners = (patch: Patch) => patch.positions.length / 3;

export class TerrainBlocks {
  private blocks = new Map<string, TerrainBlock>();
  private dirty = new Set<string>();
  constructor(
    private device: pc.GraphicsDevice,
    private makeEntity: (name: string) => pc.Entity,
    private material: () => pc.Material,
    // Casts the blocks' shadows for them, with the other still scenery's.
    private casters?: StillCasters,
    // Fewer triangles far off, for a graphics chip that is slow with them.
    private thinned = false,
  ) {}
  get size() {
    return this.blocks.size;
  }
  // The block that draws a patch, for tests and review.
  blockOf(patchKey: string) {
    return this.blocks.get(terrainBlockKey(patchKey));
  }
  // Stores a patch's new vertex arrays; its block takes them at flush(). `own`
  // when nothing else reads them: their memory goes back once they are replaced.
  set(patchKey: string, arrays: TerrainPatchArrays, own = false) {
    const key = terrainBlockKey(patchKey);
    let block = this.blocks.get(key);
    if (!block) this.blocks.set(key, (block = new TerrainBlock(this.device, this.makeEntity(`terrain block ${key}`), this.thinned)));
    if (block.set(patchKey, arrays, own)) this.dirty.add(key);
  }
  // Updates blocks with a changed patch, up to `limit`. Returns how many.
  flush(limit = Infinity) {
    this.castOwed();
    let updated = 0;
    for (const key of this.dirty) {
      if (updated >= limit) break;
      this.update(key);
      this.castOwed();
      if (this.thinned) this.blocks.get(key)!.thin();
      updated++;
    }
    return updated;
  }
  /**
   * A frame's share of the same work in battle. New buffers for a block took
   * 25 ms with the shape that casts its shadow: that follows a frame later,
   * and no other block is brought up to date in either frame.
   */
  step() {
    if (this.castOwed()) return true;
    if (!this.dirty.size) return this.thinOne();
    for (const key of this.dirty) {
      if (this.update(key, true) !== "same") break;
    }
    return true;
  }
  /** Whether step() has anything to do. */
  get waiting() {
    return !!this.owing || this.dirty.size > 0 || !!this.unthinned();
  }
  private unthinned() {
    if (this.thinned) for (const block of this.blocks.values()) if (!block.distant!.ready) return block;
    return undefined;
  }
  private thinOne() {
    const block = this.unthinned();
    block?.thin(distantBlockRules.patches);
    return !!block;
  }
  /** Draws each block as it should look from there. `scale`: how much nearer a glass or a sight brings things, less than 1. */
  lookFrom({ x, z }: { x: number; z: number }, scale = 1) {
    if (!this.thinned) return;
    for (const block of this.blocks.values()) {
      const { center, halfExtents } = block.mesh.aabb,
        away = Math.hypot(Math.max(0, Math.abs(x - center.x) - halfExtents.x), Math.max(0, Math.abs(z - center.z) - halfExtents.z)) * scale;
      block.show(away > distantBlockRules.from - (block.far ? distantBlockRules.back : 0));
    }
  }
  private owing?: TerrainBlock;
  private castOwed() {
    if (!this.owing) return false;
    this.owing.cast();
    this.owing = undefined;
    return true;
  }
  private update(key: string, sliced = false) {
    const block = this.blocks.get(key)!,
      state = block.flush(sliced);
    // It stays first in line.
    if (state === "making") return state;
    this.dirty.delete(key);
    if (!block.entity.render) {
      const instance = new pc.MeshInstance(block.mesh, this.material(), block.entity);
      instance.castShadow = !this.casters;
      block.entity.addComponent("render", { meshInstances: [instance], castShadows: instance.castShadow });
      block.shape = this.casters?.add({
        cull: instance.material!.cull,
        cascades: pc.SHADOW_CASCADE_ALL,
        layers: block.entity.render!.layers,
      });
    }
    if (state === "same") return state;
    block.owesShadow = true;
    this.owing = block;
    return state;
  }
  destroy() {
    for (const block of this.blocks.values()) {
      block.giveUp();
      block.shape?.remove();
      block.show(false);
      block.distant?.destroy();
      block.entity.destroy();
      block.mesh.destroy();
    }
    this.blocks.clear();
    this.dirty.clear();
    this.owing = undefined;
  }
}

// Unit boxes (the engine's box: 1 m, centred) placed by each transform, as one
// mesh's arrays. Normals follow each box's rotation; scales are positive.
const boxFaces: [number[], number[], number[]][] = [
  // normal, u axis, v axis
  [
    [1, 0, 0],
    [0, 0, -1],
    [0, 1, 0],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, -1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [-1, 0, 0],
    [0, 1, 0],
  ],
];
export function boxesGeometry(transforms: pc.Mat4[]) {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const p = new pc.Vec3(),
    n = new pc.Vec3();
  for (const m of transforms) {
    for (const [normal, u, v] of boxFaces) {
      const base = positions.length / 3;
      m.transformVector(n.set(normal[0], normal[1], normal[2]), n).normalize();
      for (const [su, sv] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        p.set((normal[0] + u[0] * su + v[0] * sv) / 2, (normal[1] + u[1] * su + v[1] * sv) / 2, (normal[2] + u[2] * su + v[2] * sv) / 2);
        m.transformPoint(p, p);
        positions.push(p.x, p.y, p.z);
        normals.push(n.x, n.y, n.z);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { positions, normals, indices };
}
