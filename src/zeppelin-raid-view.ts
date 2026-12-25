import * as pc from "playcanvas";
import { FxQuads } from "./engine/render/fx-quads";
import type { MapLook } from "./map-look";
import type { ZeppelinLayout } from "./zeppelin-map";
import { airshipModel } from "./zeppelin-geometry";
import { cloudBanks, sisterPoses, type CloudBank, type SisterPose } from "./zeppelin-raid";

// The Zeppelin raid's sky on screen (src/zeppelin-raid.ts): the sister ships
// as one shared vertex-coloured model placed per ship (L 44 with its own
// material, to char and glow as it burns), and the cloud banks streaming past
// as soft camera-facing puffs in one dynamic mesh.
export const cloudPuffs = 12;

// A soft round puff with a ragged edge, for the cloud quads' alpha.
export function puffPixels(size: number) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = ((i + 0.5) / size) * 2 - 1,
        v = ((j + 0.5) / size) * 2 - 1,
        d = Math.hypot(u, v);
      const ragged = 0.08 * Math.sin(Math.atan2(v, u) * 5 + d * 3) + 0.05 * Math.sin(Math.atan2(v, u) * 11);
      const a = Math.max(0, Math.min(1, (1 - d + ragged) / 0.55));
      const o = (j * size + i) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(a * a * (3 - 2 * a) * 255);
    }
  return data;
}

const hash = (n: number, salt: number) => {
  const s = Math.sin(n * 91.17 + salt * 12.7) * 43758.5453;
  return s - Math.floor(s);
};

export class ZeppelinRaidView {
  readonly root: pc.Entity;
  private ships: pc.Entity[] = [];
  readonly painted: pc.StandardMaterial;
  private burnMaterial: pc.StandardMaterial;
  private mesh: pc.Mesh;
  private quads = new FxQuads(cloudPuffs * 16, 1, 1);
  private cloudMesh: pc.Mesh;
  private texture: pc.Texture;
  private poses: SisterPose[] = [];
  private banks: CloudBank[] = [];
  private top: pc.Color;
  private shade: pc.Color;
  private into = new pc.Quat();
  private eye = new pc.Vec3();
  private right = new pc.Vec3();
  private up = new pc.Vec3();
  stats = { ships: 0, puffs: 0 };
  constructor(app: pc.AppBase, parent: pc.Entity, layout: ZeppelinLayout, look: MapLook) {
    const device = app.graphicsDevice;
    this.root = new pc.Entity("zeppelin raid");
    parent.addChild(this.root);
    const model = airshipModel(layout);
    const mesh = (this.mesh = new pc.Mesh(device));
    mesh.setPositions(model.positions);
    mesh.setNormals(model.normals);
    mesh.setColors(model.colors);
    mesh.setIndices(model.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const painted = new pc.StandardMaterial();
    painted.diffuseVertexColor = true;
    painted.gloss = 0.2;
    painted.cull = pc.CULLFACE_NONE;
    painted.update();
    this.painted = painted;
    const burn = (this.burnMaterial = new pc.StandardMaterial());
    burn.diffuseVertexColor = true;
    burn.gloss = 0.2;
    burn.cull = pc.CULLFACE_NONE;
    burn.emissive = new pc.Color(0, 0, 0);
    burn.update();
    for (const pose of sisterPoses(0)) {
      const e = new pc.Entity(`sister ship ${pose.name}`);
      const instance = new pc.MeshInstance(mesh, pose.name === "L 44" ? burn : painted, e);
      e.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
      this.root.addChild(e);
      this.ships.push(e);
    }
    // Cloud: unlit quads coloured per puff, lit side toward the low sun.
    this.top = new pc.Color().fromString(look.cloudSea?.top ?? look.sky.cloud);
    this.shade = new pc.Color().fromString(look.cloudSea?.shade ?? look.sky.horizon);
    this.texture = new pc.Texture(device, {
      name: "cloud puff",
      width: 64,
      height: 64,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    (this.texture.lock() as Uint8Array).set(puffPixels(64));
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
    const qm = (this.cloudMesh = new pc.Mesh(device));
    qm.setPositions(this.quads.positions);
    const normals = new Float32Array(this.quads.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    qm.setNormals(normals);
    qm.setUvs(0, this.quads.uvs);
    qm.setColors32(this.quads.colors);
    qm.setIndices(this.quads.indices);
    qm.update(pc.PRIMITIVE_TRIANGLES);
    const clouds = new pc.Entity("cloud banks"),
      instance = new pc.MeshInstance(qm, m, clouds);
    instance.cull = false;
    clouds.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(clouds);
  }
  /** One of the ships, for a mission that steers for her; and paint for her other than the usual. */
  ship(name: SisterPose["name"]): pc.Entity | undefined {
    return this.ships[this.poses.findIndex((p) => p.name === name)];
  }
  paint(name: SisterPose["name"], material: pc.StandardMaterial) {
    for (const mi of this.ship(name)?.render?.meshInstances ?? []) if (mi.material !== material) mi.material = material;
  }
  get sisterPoses(): readonly SisterPose[] {
    return this.poses;
  }
  draw(seconds: number, eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3) {
    // Sister ships.
    const poses = sisterPoses(seconds, this.poses);
    let shown = 0;
    poses.forEach((p, i) => {
      const e = this.ships[i];
      e.enabled = p.visible;
      if (!p.visible) return;
      shown++;
      e.setLocalPosition(p.x, p.y, p.z);
      e.setLocalEulerAngles(p.roll * 57.2958, 0, p.pitch * 57.2958);
      e.setLocalScale(p.scale, p.scale, p.scale);
      if (p.name === "L 44" && p.fire > 0) {
        // The doped linen chars and the frame glows through it.
        const flicker = 0.75 + 0.25 * Math.sin(seconds * 23) * Math.sin(seconds * 7.3);
        const glow = Math.min(1, p.fire * 1.4) * (1 - p.burnt * 0.5) * flicker;
        this.burnMaterial.emissive.set(0.4 * glow, 0.1 * glow, 0.015 * glow);
        this.burnMaterial.diffuse.set(
          Math.max(0.12, 1 - p.fire * 0.5 - p.burnt * 0.4),
          Math.max(0.1, 1 - p.fire * 0.55 - p.burnt * 0.4),
          Math.max(0.1, 1 - p.fire * 0.6 - p.burnt * 0.4),
        );
        this.burnMaterial.update();
      }
    });
    this.stats.ships = shown;
    // Cloud banks: each a cluster of puffs, brighter on top.
    const q = this.quads;
    // The world turns about the ship as she steers: the eye goes into its frame.
    const into = this.into.copy(this.root.getRotation()).invert(),
      e = into.transformVector(eye, this.eye),
      r1 = into.transformVector(right, this.right),
      u1 = into.transformVector(up, this.up);
    q.begin([e.x, e.y, e.z], [r1.x, r1.y, r1.z], [u1.x, u1.y, u1.z]);
    let puffs = 0;
    for (const b of cloudBanks(seconds, this.banks)) {
      for (let k = 0; k < cloudPuffs; k++) {
        const r = (salt: number) => hash(b.seed + k * 13, salt);
        const dx = (r(1) - 0.5) * b.size * 1.5,
          dz = (r(2) - 0.5) * b.size * 0.9,
          high = r(3);
        const dy = (high - 0.35) * b.size * 0.3,
          size = b.size * (0.7 + r(4) * 0.6);
        const lit = 0.35 + 0.65 * high,
          c = (a: number, s: number) => s + (a - s) * lit;
        if (
          q.sprite(
            b.x + dx,
            b.y + dy,
            b.z + dz,
            size,
            size * 0.72,
            (r(5) - 0.5) * 0.6,
            0,
            c(this.top.r, this.shade.r),
            c(this.top.g, this.shade.g),
            c(this.top.b, this.shade.b),
            0.3 + 0.2 * r(6),
          )
        )
          puffs++;
      }
    }
    this.stats.puffs = puffs;
    q.end();
    this.cloudMesh.setPositions(q.positions);
    this.cloudMesh.setUvs(0, q.uvs);
    this.cloudMesh.setColors32(q.colors);
    this.cloudMesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  destroy() {
    this.root.destroy();
    this.mesh.destroy();
    this.cloudMesh.destroy();
    this.texture.destroy();
    this.burnMaterial.destroy();
  }
}
