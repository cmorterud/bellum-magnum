import * as pc from "playcanvas";
import { uploadInstances } from "./used-upload";

// A thing of a few meshes that lies about in many copies, such as a rifle on
// the ground: one draw a mesh for all the copies in view, where each copy was
// a draw a mesh. The engine can't leave single copies out of such a draw, so
// they are tested here, once the frame's camera stands.

export type Part = { mesh: pc.Mesh; material: pc.Material };
type Placed = { data: Float32Array; reach: number };
type Kind = { draws: pc.MeshInstance[]; buffer: pc.VertexBuffer; data: Float32Array; room: number; copies: Placed[] };

/** A ball around a thing, tested against what a camera sees. */
export class ViewTest {
  private frustum = new pc.Frustum();
  private ball = new pc.BoundingSphere();
  private seen = new pc.Mat4();
  /** The camera where it stands now, not where the engine last drew from. */
  look(camera: pc.CameraComponent) {
    this.frustum.setFromMat4(this.seen.mul2(camera.projectionMatrix, camera.viewMatrix));
    return this;
  }
  sees(x: number, y: number, z: number, radius: number) {
    this.ball.center.set(x, y, z);
    this.ball.radius = radius;
    return this.frustum.containsSphere(this.ball) > 0;
  }
}

export class InstancedCopies {
  private kinds = new Map<readonly Part[], Kind>();
  private node = new pc.GraphNode("instanced copies");
  constructor(
    private app: pc.AppBase,
    private layerId = pc.LAYERID_WORLD,
  ) {}

  /** One more copy of `parts` this frame. `world` is kept, not copied; `reach` is how far the thing goes from its origin. */
  add(parts: readonly Part[], world: Float32Array, reach: number) {
    let kind = this.kinds.get(parts);
    if (!kind) this.kinds.set(parts, (kind = this.make(parts)));
    kind.copies.push({ data: world, reach });
  }

  /** Sends the copies `view` sees, or all of them, and starts the next frame's list. */
  flush(view?: Pick<ViewTest, "sees">) {
    for (const kind of this.kinds.values()) {
      const seen = view ? kind.copies.filter(({ data: d, reach }) => view.sees(d[12], d[13], d[14], reach)) : kind.copies,
        shown = seen.length;
      if (shown > kind.room) this.give(kind, shown * 2);
      for (let i = 0; i < shown; i++) kind.data.set(seen[i].data, i * 16);
      kind.copies.length = 0;
      if (shown) uploadInstances(kind.buffer, kind.data, shown);
      for (const draw of kind.draws) {
        draw.visible = shown > 0;
        draw.instancingCount = shown;
      }
    }
  }

  destroy() {
    for (const kind of this.kinds.values()) {
      this.app.scene.layers.getLayerById(this.layerId)?.removeMeshInstances(kind.draws, true);
      for (const draw of kind.draws) draw.destroy();
      kind.buffer.destroy();
    }
    this.kinds.clear();
  }

  private make(parts: readonly Part[]) {
    const draws = parts.map(({ mesh, material }) => {
        const draw = new pc.MeshInstance(mesh, material, this.node);
        draw.castShadow = false;
        draw.receiveShadow = true;
        return draw;
      }),
      kind = { draws, room: 0, copies: [] } as unknown as Kind;
    this.give(kind, 16);
    // Not its shadows: those take a shape of their own (instanced-casters.ts).
    this.app.scene.layers.getLayerById(this.layerId)!.addMeshInstances(draws, true);
    return kind;
  }

  private give(kind: Kind, room: number) {
    const device = this.app.graphicsDevice;
    kind.buffer?.destroy();
    kind.room = room;
    kind.data = new Float32Array(room * 16);
    kind.buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), room, { usage: pc.BUFFER_DYNAMIC });
    for (const draw of kind.draws) draw.setInstancing(kind.buffer);
  }
}
