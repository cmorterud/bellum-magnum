// Every wire belt on the map in two meshes, posts and strands. Each segment has
// a place of its own in both, so a shell that cuts wire rewrites only the
// segments it touched. Making both meshes again took 14 to 22 ms in a frame
// already busy with the blast.
import * as pc from "playcanvas";
import { finish, type Work } from "../engine/sliced-work";
import { backdropBoxMesh } from "../backdrop";
import type { MapDefinition, WireSegment } from "../map";
import { groundWire, wireSegmentGeometry } from "../no-mans-land";

// A cut segment is laid with 3 broken stakes and a tangle of 18 strands.
const cutBoxes = 3,
  cutLineVertices = 36,
  boxVertices = 24,
  boxIndices = 36;
// Ground under a segment can sink this far before its mesh would be culled wrongly.
const sink = 8;

interface Slot {
  cut: boolean;
  posts: { first: number; room: number };
  strands: { first: number; room: number };
}
type Streams = Partial<Record<string, ArrayLike<number>>>;

/** Every segment as it lies now, worked out a few at a time. */
export function* layWire(map: MapDefinition): Work<LaidSegment[]> {
  const laid: LaidSegment[] = [];
  for (const [n, segment] of groundWire(map).entries()) {
    const cut = isCut(map, segment);
    laid.push({ cut, ...wireSegmentGeometry(map, segment, n, cut) });
    if (n % 6 === 5) yield "no man's land";
  }
  return laid;
}
export type LaidSegment = { cut: boolean } & ReturnType<typeof wireSegmentGeometry>;

export class WireBelts {
  private slots: Slot[] = [];
  private posts: pc.Mesh;
  private strands: pc.Mesh;

  constructor(
    map: MapDefinition,
    device: pc.GraphicsDevice,
    readonly root: pc.Entity,
    materials: { posts: pc.Material; strands: pc.Material },
    built: LaidSegment[] = finish(layWire(map)),
  ) {
    let post = 0,
      strand = 0;
    for (const { cut, boxes, lines } of built) {
      const slot = {
        cut,
        posts: { first: post, room: Math.max(boxes.length, cutBoxes) * boxVertices },
        strands: { first: strand, room: Math.max(lines.length / 3, cutLineVertices) },
      };
      this.slots.push(slot);
      post += slot.posts.room;
      strand += slot.strands.room;
    }
    this.posts = new pc.Mesh(device);
    this.strands = new pc.Mesh(device);
    const zeros = (n: number) => new Float32Array(n);
    this.posts.setPositions(zeros(post * 3));
    this.posts.setNormals(zeros(post * 3));
    this.posts.setColors(zeros(post * 4));
    // Every box has the same corners in the same order.
    const box = backdropBoxMesh([{ x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, color: "#000000" }]).indices,
      indices = new Uint32Array((post / boxVertices) * boxIndices);
    for (let i = 0; i < indices.length; i++) indices[i] = box[i % boxIndices] + Math.floor(i / boxIndices) * boxVertices;
    this.posts.setIndices(indices);
    this.posts.update(pc.PRIMITIVE_TRIANGLES, false);
    this.strands.setPositions(zeros(strand * 3));
    this.strands.setNormals(zeros(strand * 3));
    this.strands.update(pc.PRIMITIVE_LINES, false);
    const low = new pc.Vec3(Infinity, Infinity, Infinity),
      high = new pc.Vec3(-Infinity, -Infinity, -Infinity);
    built.forEach((segment, i) => this.lay(this.slots[i], segment, low, high));
    low.y -= sink;
    for (const mesh of [this.posts, this.strands]) {
      const box = new pc.BoundingBox();
      box.setMinMax(low, high);
      mesh.aabb = box;
      mesh.vertexBuffer!.unlock();
    }
    const instances = [new pc.MeshInstance(this.posts, materials.posts, root), new pc.MeshInstance(this.strands, materials.strands, root)];
    root.addComponent("render", { meshInstances: instances });
    // After the component, whose castShadows (on) is copied onto every instance it is given.
    instances[1].castShadow = false;
  }

  /** Lays the newly cut segments again, and those a blast at `near` moved the ground under.
   * False when the map has other belts than these: new wire needs new meshes. */
  relay(map: MapDefinition, near: { x: number; z: number }) {
    const belts = groundWire(map);
    if (belts.length !== this.slots.length) return false;
    for (const [n, segment] of belts.entries()) {
      const slot = this.slots[n],
        cut = isCut(map, segment);
      if (slot.cut === cut && Math.hypot(segment.x - near.x, segment.z - near.z) >= 10) continue;
      slot.cut = cut;
      this.lay(slot, wireSegmentGeometry(map, segment, n, cut));
      for (const [mesh, { first, room }] of [
        [this.posts, slot.posts],
        [this.strands, slot.strands],
      ] as const) {
        // The buffer holds all positions, then all normals, then all colours:
        // a segment has a stretch of its own in each.
        const buffer = mesh.vertexBuffer!;
        for (const { offset, stride } of buffer.format.elements) buffer.unlock(offset + first * stride, room * stride);
      }
    }
    return true;
  }

  private lay(slot: Slot, geometry: ReturnType<typeof wireSegmentGeometry>, low?: pc.Vec3, high?: pc.Vec3) {
    const posts = backdropBoxMesh(geometry.boxes);
    write(this.posts, slot.posts, {
      [pc.SEMANTIC_POSITION]: posts.positions,
      [pc.SEMANTIC_NORMAL]: posts.normals,
      [pc.SEMANTIC_COLOR]: posts.colors,
    });
    write(this.strands, slot.strands, {
      [pc.SEMANTIC_POSITION]: geometry.lines,
      [pc.SEMANTIC_NORMAL]: geometry.lines.map((_, i) => (i % 3 === 1 ? 1 : 0)),
    });
    if (!low || !high) return;
    for (const points of [posts.positions, geometry.lines])
      for (let i = 0; i < points.length; i += 3) {
        const at = new pc.Vec3(points[i], points[i + 1], points[i + 2]);
        low.min(at);
        high.max(at);
      }
  }
}

const isCut = (map: MapDefinition, segment: WireSegment) => !!map.destruction?.wire?.[segment.id];

// The places a segment doesn't use all repeat its first vertex: nothing is drawn there.
function write(mesh: pc.Mesh, { first, room }: { first: number; room: number }, streams: Streams) {
  const buffer = mesh.vertexBuffer!,
    data = new Float32Array(buffer.lock() as ArrayBuffer);
  for (const element of buffer.format.elements) {
    const values = streams[element.name]!,
      size = element.numComponents,
      stride = element.stride / 4,
      used = values.length / size;
    let at = element.offset / 4 + first * stride;
    for (let v = 0; v < room; v++, at += stride) for (let k = 0; k < size; k++) data[at + k] = values[(v < used ? v : 0) * size + k];
  }
}
