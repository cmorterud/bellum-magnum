import * as pc from "playcanvas";
import { backdropBoxMesh, type BoxMesh } from "./backdrop";
import { FxQuads } from "./engine/render/fx-quads";
import type { MapDefinition } from "./map";
import {
  craftAt,
  craftBoxes,
  type Craft,
  type CraftKind,
  flyAt,
  fliesPerSwarm,
  flySwarms,
  harbourCraft,
  heatAtlasPixels,
  shimmerBands,
  shimmerCount,
  type Swarm,
} from "./heat-and-sea";

type Quality = keyof typeof shimmerCount;
const turned = new pc.Quat(),
  rolled = new pc.Quat(),
  place = new pc.Vec3(),
  stands = new pc.Mat4();
// Swarms drawn round the viewer, and how near.
const flyReach = 14,
  maxSwarms = 6;

// Gallipoli's heat and sea (src/heat-and-sea.ts) on screen: the small craft
// a draw a kind, and the shimmer bands and flies as quads in one dynamic
// mesh.
export class HeatSeaView {
  readonly root: pc.Entity;
  private boats: { craft: Craft[]; at: Float32Array; buffer: pc.VertexBuffer }[];
  private quads = new FxQuads(shimmerCount.high + maxSwarms * fliesPerSwarm, 4, 2);
  private quadMesh: pc.Mesh;
  private texture: pc.Texture;
  private swarms: Swarm[];
  stats = { shimmer: 0, flies: 0, craft: harbourCraft.length };
  constructor(
    app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    private quality: Quality,
    /** The boats made in Blender, once they have come. */
    craftModel: (kind: CraftKind) => BoxMesh | undefined = () => undefined,
  ) {
    const device = app.graphicsDevice;
    this.root = new pc.Entity("heat and sea");
    parent.addChild(this.root);
    this.swarms = flySwarms(map);
    const painted = new pc.StandardMaterial();
    painted.diffuseVertexColor = true;
    painted.gloss = 0.15;
    painted.update();
    this.boats = [...new Set(harbourCraft.map((c) => c.kind))].map((kind) => {
      const craft = harbourCraft.filter((c) => c.kind === kind),
        data = craftModel(kind) ?? backdropBoxMesh(craftBoxes(kind)),
        mesh = new pc.Mesh(device);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const at = new Float32Array(craft.length * 16),
        buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), craft.length, {
          usage: pc.BUFFER_DYNAMIC,
        }),
        boats = new pc.Entity(`${kind}s`),
        instance = new pc.MeshInstance(mesh, painted, boats);
      instance.setInstancing(buffer);
      // They lie all along the beach and out to the ships.
      instance.cull = false;
      boats.addComponent("render", { meshInstances: [instance], castShadows: false });
      this.root.addChild(boats);
      return { craft, at, buffer };
    });
    // Shimmer and flies: unlit quads, colour and alpha per quad.
    this.texture = new pc.Texture(device, {
      name: "heat atlas",
      width: 128,
      height: 64,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    (this.texture.lock() as Uint8Array).set(heatAtlasPixels(32));
    this.texture.unlock();
    const m = new pc.StandardMaterial();
    m.diffuse = new pc.Color(0, 0, 0);
    m.emissive = new pc.Color(1, 1, 1);
    m.emissiveVertexColor = true;
    m.emissiveVertexColorChannel = "rgb";
    m.opacityMap = this.texture;
    m.opacityMapChannel = "a";
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.useLighting = false;
    m.useFog = true;
    m.update();
    const qm = (this.quadMesh = new pc.Mesh(device));
    qm.setPositions(this.quads.positions);
    const normals = new Float32Array(this.quads.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    qm.setNormals(normals);
    qm.setUvs(0, this.quads.uvs);
    qm.setColors32(this.quads.colors);
    qm.setIndices(this.quads.indices);
    qm.update(pc.PRIMITIVE_TRIANGLES);
    const air = new pc.Entity("heat shimmer and flies"),
      airInstance = new pc.MeshInstance(qm, m, air);
    airInstance.cull = false;
    air.addComponent("render", { meshInstances: [airInstance], castShadows: false, receiveShadows: false });
    this.root.addChild(air);
  }
  setQuality(quality: Quality) {
    this.quality = quality;
  }
  draw(eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3, forward: pc.Vec3, seconds: number, glare: string) {
    this.drawBoats(seconds);
    const q = this.quads;
    q.begin([eye.x, eye.y, eye.z], [right.x, right.y, right.z], [up.x, up.y, up.z]);
    // Shimmer takes the glare colour of the horizon, only when looking out
    // across the ground rather than up or down at it.
    const level = 1 - Math.min(1, Math.abs(forward.y) * 2.5),
      tint = new pc.Color().fromString(glare);
    let shimmer = 0;
    if (level > 0.05)
      for (const s of shimmerBands(this.map, eye, forward, seconds, shimmerCount[this.quality]))
        if (q.sprite(s.x, s.y, s.z, s.w, s.h, 0, s.frame, tint.r, tint.g, tint.b, s.alpha * level)) shimmer++;
    this.stats.shimmer = shimmer;
    // Flies over the nearest swarms.
    let flies = 0,
      drawn = 0;
    for (const s of this.swarms) {
      if (drawn >= maxSwarms || Math.hypot(s.x - eye.x, s.z - eye.z) > flyReach) continue;
      drawn++;
      for (let i = 0; i < fliesPerSwarm; i++) {
        const f = flyAt(s, i, seconds);
        if (q.sprite(f.x, f.y, f.z, 0.03, 0.03, 0, 4, 0.06, 0.06, 0.05, 0.9)) flies++;
      }
    }
    this.stats.flies = flies;
    q.end();
    this.quadMesh.setPositions(q.positions);
    this.quadMesh.setUvs(0, q.uvs);
    this.quadMesh.setColors32(q.colors);
    this.quadMesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  private drawBoats(seconds: number) {
    for (const { craft, at, buffer } of this.boats) {
      for (const [i, c] of craft.entries()) {
        const { x, y, z, yaw, roll } = craftAt(c, seconds);
        // Rolled about the keel, then turned to the heading.
        turned.setFromAxisAngle(pc.Vec3.UP, yaw * pc.math.RAD_TO_DEG).mul(rolled.setFromAxisAngle(pc.Vec3.BACK, roll * pc.math.RAD_TO_DEG));
        at.set(stands.setTRS(place.set(x, y, z), turned, pc.Vec3.ONE).data, i * 16);
      }
      buffer.setData(at.buffer as ArrayBuffer);
    }
  }
  destroy() {
    this.root.destroy();
    for (const { buffer } of this.boats) buffer.destroy();
    this.quadMesh.destroy();
    this.texture.destroy();
  }
}
