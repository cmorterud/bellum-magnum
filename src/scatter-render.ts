import * as pc from "playcanvas";
import { uploadInstances } from "./engine/render/used-upload";
import type { MapDefinition } from "./map";
import type { Quality } from "./graphics-quality";
import { ScatterField, scatterMesh, scatterRules } from "./ground-scatter";
import { ScatterRing } from "./scatter-ring";

// Draws the ground scatter ring (src/ground-scatter.ts): one instanced mesh
// per kind, so at most nine draw calls for every piece on screen. Pieces cast
// no shadow and have no collider; the instance buffers are refilled only when
// the eye has moved a step or a chunk changed.
export class GroundScatterView {
  readonly root = new pc.Entity("ground scatter");
  readonly ring: ScatterRing;
  private pieces: { instance: pc.MeshInstance; buffer: pc.VertexBuffer; entity: pc.Entity }[] = [];
  constructor(
    app: pc.AppBase,
    parent: pc.Entity,
    readonly map: MapDefinition,
    readonly quality: Quality,
    material: pc.Material,
    leaves: pc.Material,
  ) {
    const field = new ScatterField(map, { low: scatterRules.lowDensity, medium: scatterRules.mediumDensity, high: 1 }[quality]);
    this.ring = new ScatterRing(field);
    parent.addChild(this.root);
    const device = app.graphicsDevice;
    for (const kind of field.kinds) {
      const data = scatterMesh(kind, scatterRules.blades[quality]);
      const mesh = new pc.Mesh(device);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      if (data.uvs) mesh.setUvs(0, data.uvs);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const entity = new pc.Entity(`scatter ${kind.id}`);
      this.root.addChild(entity);
      const instance = new pc.MeshInstance(mesh, data.uvs ? leaves : material, entity);
      instance.castShadow = false;
      instance.receiveShadow = true;
      // The ring surrounds the eye; the mesh's own bounds say nothing about it.
      instance.cull = false;
      const buffer = new pc.VertexBuffer(
        device,
        pc.VertexFormat.getDefaultInstancingFormat(device),
        this.ring.capacity[this.pieces.length],
        { usage: pc.BUFFER_DYNAMIC },
      );
      instance.setInstancing(buffer);
      instance.instancingCount = 0;
      entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: true });
      entity.enabled = false;
      this.pieces.push({ instance, buffer, entity });
    }
  }
  // Refills chunks within `budgetMs` and uploads the ring when it changed.
  update(x: number, y: number, z: number, budgetMs: number) {
    if (!this.ring.update(x, y, z, budgetMs)) return false;
    for (const [k, piece] of this.pieces.entries()) {
      const count = this.ring.counts[k];
      uploadInstances(piece.buffer, this.ring.data[k], count);
      piece.instance.instancingCount = count;
      if (piece.entity.enabled !== count > 0) piece.entity.enabled = count > 0;
    }
    return true;
  }
  // For the shader warm-up: one piece of each kind drawn at `at`. A match that
  // opens off the laid-out field (the cavalry's ridge) has none near the eye,
  // and the first one ridden up to built its shader. Returns the undo.
  warm(at: pc.Vec3) {
    const matrix = new pc.Mat4().setTranslate(at.x, at.y, at.z).data;
    for (const [k, { buffer, instance, entity }] of this.pieces.entries()) {
      if (entity.enabled) continue;
      this.ring.data[k].set(matrix);
      uploadInstances(buffer, this.ring.data[k], 1);
      instance.instancingCount = 1;
      entity.enabled = true;
    }
    return () => {
      for (const [k, { instance, entity }] of this.pieces.entries()) {
        instance.instancingCount = this.ring.counts[k];
        entity.enabled = this.ring.counts[k] > 0;
      }
    };
  }
  // Chunks share the terrain patch grid, so a crater's patch keys name them.
  invalidate(keys: Iterable<string>) {
    this.ring.invalidate(keys);
  }
  drawn() {
    return this.ring.total();
  }
  destroy() {
    for (const piece of this.pieces) {
      piece.buffer.destroy();
      piece.instance.mesh?.destroy();
    }
    this.pieces = [];
    this.root.destroy();
  }
}
