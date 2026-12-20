import * as pc from "playcanvas";
import { backdropBoxMesh } from "./backdrop";
import { FxQuads } from "./engine/render/fx-quads";
import type { MapDefinition } from "./map";
import {
  craftAt,
  craftBoxes,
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
// Swarms drawn round the viewer, and how near.
const flyReach = 14,
  maxSwarms = 6;

// Gallipoli's heat and sea (src/heat-and-sea.ts) on screen: the small craft
// as one vertex-coloured mesh rewritten each frame, and the shimmer bands
// and flies as quads in one dynamic mesh. Two draws in all.
export class HeatSeaView {
  readonly root: pc.Entity;
  private boats: { mesh: pc.Mesh; local: { positions: number[]; normals: number[] }[]; positions: Float32Array; normals: Float32Array };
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
  ) {
    const device = app.graphicsDevice;
    this.root = new pc.Entity("heat and sea");
    parent.addChild(this.root);
    this.swarms = flySwarms(map);
    // Craft: each hull's boxes at the origin, placed every frame.
    const local = harbourCraft.map((c) => {
      const m = backdropBoxMesh(craftBoxes(c.kind));
      return { positions: [...m.positions], normals: [...m.normals] };
    });
    const all = backdropBoxMesh(harbourCraft.flatMap((c) => craftBoxes(c.kind)));
    const mesh = new pc.Mesh(device);
    mesh.setPositions(all.positions);
    mesh.setNormals(all.normals);
    mesh.setColors(all.colors);
    mesh.setIndices(all.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const painted = new pc.StandardMaterial();
    painted.diffuseVertexColor = true;
    painted.gloss = 0.15;
    painted.update();
    const boats = new pc.Entity("small craft"),
      boatInstance = new pc.MeshInstance(mesh, painted, boats);
    boatInstance.cull = false;
    boats.addComponent("render", { meshInstances: [boatInstance], castShadows: false });
    this.root.addChild(boats);
    this.boats = { mesh, local, positions: new Float32Array(all.positions.length), normals: new Float32Array(all.normals.length) };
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
    const b = this.boats;
    let o = 0;
    harbourCraft.forEach((c, i) => {
      const at = craftAt(c, seconds),
        cy = Math.cos(at.yaw),
        sy = Math.sin(at.yaw),
        cr = Math.cos(at.roll),
        sr = Math.sin(at.roll);
      const { positions, normals } = b.local[i];
      for (let k = 0; k < positions.length; k += 3, o += 3) {
        // Roll about the keel (z), then turn to the heading.
        const px = positions[k] * cr - positions[k + 1] * sr,
          py = positions[k] * sr + positions[k + 1] * cr,
          pz = positions[k + 2];
        const nx = normals[k] * cr - normals[k + 1] * sr,
          ny = normals[k] * sr + normals[k + 1] * cr,
          nz = normals[k + 2];
        b.positions[o] = at.x + px * cy + pz * sy;
        b.positions[o + 1] = at.y + py;
        b.positions[o + 2] = at.z - px * sy + pz * cy;
        b.normals[o] = nx * cy + nz * sy;
        b.normals[o + 1] = ny;
        b.normals[o + 2] = -nx * sy + nz * cy;
      }
    });
    b.mesh.setPositions(b.positions);
    b.mesh.setNormals(b.normals);
    b.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  destroy() {
    this.root.destroy();
    this.boats.mesh.destroy();
    this.quadMesh.destroy();
    this.texture.destroy();
  }
}
