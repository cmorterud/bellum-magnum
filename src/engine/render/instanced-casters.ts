import * as pc from "playcanvas";
import { uploadInstances } from "./used-upload";

// Moving models that must stay separate meshes (a soldier's torso swaps its
// detail with distance) each cost a draw in every shadow cascade. Models with
// the same mesh and material cast together here: each frame their world
// matrices fill one instance buffer, and a caster that is only in the shadow
// maps draws them all at once. The view still draws each on its own, so it
// culls and swaps detail as before.

type Group = {
  instance: pc.MeshInstance;
  buffer: pc.VertexBuffer;
  data: Float32Array;
  count: number;
  bounds: pc.BoundingBox;
  idle: number;
};

export const instancedCasterRules = {
  // Instances a new group has room for; it doubles when full.
  room: 16,
  // Frames a group casts nothing before it is let go.
  keep: 600,
};

export class InstancedCasters {
  private groups = new Map<pc.Mesh, Map<pc.Material, Group>>();
  private node = new pc.GraphNode("instanced shadows");
  constructor(
    private app: pc.AppBase,
    private layerId = pc.LAYERID_WORLD,
  ) {}

  // Draws one model's shadow with the others this frame, in the shape of
  // `mesh` if given. The model's own caster must be off. `bend`: three numbers
  // for the material's vertex shader, carried in the matrix's unused last row
  // (instance_line1.w to instance_line3.w).
  add(model: pc.MeshInstance, mesh = model.mesh, bend?: ArrayLike<number>) {
    const { material } = model;
    if (!mesh || !material || !model.visible) return;
    const world = model.node.getWorldTransform().data;
    // A model hidden by scaling it away casts nothing.
    if (Math.abs(world[0]) + Math.abs(world[1]) + Math.abs(world[2]) < 1e-6) return;
    let byMaterial = this.groups.get(mesh);
    if (!byMaterial) this.groups.set(mesh, (byMaterial = new Map()));
    let group = byMaterial.get(material);
    if (!group) byMaterial.set(material, (group = this.make(mesh, material, model.shadowCascadeMask)));
    if (group.count * 16 === group.data.length) this.grow(group);
    const at = group.count * 16;
    group.data.set(world, at);
    if (bend) {
      group.data[at + 3] = bend[0];
      group.data[at + 7] = bend[1];
      group.data[at + 11] = bend[2];
    }
    if (group.count++) group.bounds.add(model.aabb);
    else group.bounds.copy(model.aabb);
  }

  // Sends the frame's matrices, and starts the next frame's list.
  flush() {
    for (const [mesh, byMaterial] of this.groups) {
      for (const [material, group] of byMaterial) {
        const { instance, count } = group;
        instance.visible = count > 0;
        instance.instancingCount = count;
        if (count) {
          uploadInstances(group.buffer, group.data, count);
          instance.aabb = group.bounds;
          group.idle = 0;
        } else if (++group.idle > instancedCasterRules.keep) {
          this.drop(group);
          byMaterial.delete(material);
        }
        group.count = 0;
      }
      if (!byMaterial.size) this.groups.delete(mesh);
    }
  }

  destroy() {
    for (const byMaterial of this.groups.values()) for (const group of byMaterial.values()) this.drop(group);
    this.groups.clear();
  }

  private get layer() {
    return this.app.scene.layers.getLayerById(this.layerId)!;
  }

  private bufferFor(instances: number) {
    const device = this.app.graphicsDevice;
    return new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), instances, { usage: pc.BUFFER_DYNAMIC });
  }

  private make(mesh: pc.Mesh, material: pc.Material, cascades: number): Group {
    const instance = new pc.MeshInstance(mesh, material, this.node),
      buffer = this.bufferFor(instancedCasterRules.room);
    instance.setInstancing(buffer);
    instance.castShadow = true;
    instance.shadowCascadeMask = cascades;
    (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
    this.layer.addShadowCasters([instance]);
    const data = new Float32Array(instancedCasterRules.room * 16);
    return { instance, buffer, data, count: 0, bounds: new pc.BoundingBox(), idle: 0 };
  }

  private grow(group: Group) {
    const data = new Float32Array(group.data.length * 2);
    data.set(group.data);
    group.data = data;
    group.buffer.destroy();
    group.buffer = this.bufferFor(data.length / 16);
    group.instance.setInstancing(group.buffer);
  }

  private drop(group: Group) {
    this.layer.removeShadowCasters([group.instance]);
    group.instance.destroy();
    group.buffer.destroy();
  }
}
