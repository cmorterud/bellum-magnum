// Horses and riders on screen: a few draws for the whole field, however many
// there are. The bodies are src/cavalry/horse-shape.ts, their poses a table
// from src/cavalry/gait.ts, and the shader (src/cavalry/horse-shader.ts) puts
// the two together. Whoever has riders to show hands them over once a frame.
import * as pc from "playcanvas";
import { nearCascades } from "../detail-budget";
import { setMaterialChunk } from "../engine/render/shader-chunks";
import { uploadInstances } from "../engine/render/used-upload";
import { poseTable, tableBones, tableRows } from "./gait";
import { riderDiffusePS, riderInstancingVS, riderNormalVS, riderStride, riderTransformVS } from "./horse-shader";
import { horseMesh } from "./horse-shape";
import { gunnerMesh, riderFaces, riderMesh } from "./rider-shape";
import type { Detail, SkinnedMesh } from "./skin-builder";

/** One horse and whoever is on him, as this frame should draw them. */
export interface Mounted {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up, and leaning to his right, radians. */
  pitch: number;
  lean: number;
  size: number;
  /** A number of his own, 0 to 1. */
  own: number;
  /** Rows of the pose table (clipRow, riderRow): his, the one he is coming from, how far he has come. */
  row: number;
  from: number;
  blend: number;
  riderRow: number;
  coat: number;
  /** Whether he is on the player's side. */
  ours: boolean;
  /** How hard the air tears at his mane and cloak, 0 to 1. */
  blow: number;
  horse: boolean;
  rider: boolean;
  /** A gunner on his own feet, in place of a rider. */
  afoot?: boolean;
  /** The player himself, seen with his own eyes: arms, legs and sabre, but no head or body in the way. */
  bare?: boolean;
}
export const ridersRules = {
  // Metres from the eye at which the full shape and then the middle one give way.
  near: 15,
  mid: 42,
  // Shadows of their own, near the eye; a dark patch does for the rest.
  shadow: 30,
};
/** Bay, brown, chestnut and black: walers, with sun on them. */
export const coats = ["#7a4b30", "#573a28", "#8d5a3c", "#3a2c25"];
const manes = ["#1f1712", "#1c1512", "#7b4a2b", "#17120f"];
const linear = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

const semantics = [pc.SEMANTIC_ATTR10, pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR13];
type Bucket = { instance: pc.MeshInstance; buffer: pc.VertexBuffer; data: Float32Array; count: number; shadow: boolean };
const details: Detail[] = ["near", "mid", "far"];
type Slot = `horse-${Detail | "shadow"}` | `rider-${"mid" | "far" | "shadow"}` | `rider-near-${number}` | "gunner";
/** The regular soldiers' surface atlas (src/model-surfaces.ts), as the renderer has it. */
export interface RiderSurfaces {
  diffuse: pc.Texture;
  normal: pc.Texture;
  gloss: pc.Texture;
}

export interface RidersLook {
  blue: string;
  red: string;
  dust: string;
}
export class RidersView {
  readonly root = new pc.Entity("riders");
  private material: pc.StandardMaterial;
  private poses: pc.Texture;
  private meshes: pc.Mesh[] = [];
  private buckets = {} as Record<Slot, Bucket>;
  private seconds = 0;
  // The engine fits the depth of the shadow map to its casters' boxes; out on the plain there are no others.
  private cast = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3());
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private capacity: number,
    look: RidersLook,
    surfaces: RiderSurfaces,
    private shadows = true,
  ) {
    parent.addChild(this.root);
    this.poses = this.table();
    this.material = this.dress(look, surfaces);
  }
  /** Makes the bodies, one a step: together they would hold the page up. */
  *build() {
    for (const who of ["horse", "rider"] as const)
      for (const detail of details) {
        // Close by every man has a face of his own.
        if (who === "rider" && detail === "near") {
          for (let face = 0; face < riderFaces; face++) {
            this.buckets[`rider-near-${face}`] = this.bucket(this.mesh(riderMesh("near", face)), false);
            yield "a rider";
          }
          continue;
        }
        const mesh = this.mesh(who === "horse" ? horseMesh(detail) : riderMesh(detail));
        this.buckets[`${who}-${detail}` as Slot] = this.bucket(mesh, false);
        if (detail === "mid" && this.shadows) this.buckets[`${who}-shadow`] = this.bucket(mesh, true);
        yield who;
      }
    this.buckets.gunner = this.bucket(this.mesh(gunnerMesh()), false);
    yield "a gunner";
  }
  private table() {
    const width = tableBones * 3,
      texture = new pc.Texture(this.app.graphicsDevice, {
        name: "horse and rider poses",
        width,
        height: tableRows,
        format: pc.PIXELFORMAT_RGBA32F,
        mipmaps: false,
        minFilter: pc.FILTER_NEAREST,
        magFilter: pc.FILTER_NEAREST,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      });
    (texture.lock() as Float32Array).set(poseTable());
    texture.unlock();
    return texture;
  }
  private dress(look: RidersLook, surfaces: RiderSurfaces) {
    const m = new pc.StandardMaterial();
    m.name = "horse and rider";
    m.diffuseVertexColor = true;
    m.diffuseMap = surfaces.diffuse;
    m.normalMap = surfaces.normal;
    m.bumpiness = 0.45;
    m.glossMap = surfaces.gloss;
    m.glossMapChannel = "r";
    m.gloss = 0.7;
    m.specular = new pc.Color(0.13, 0.125, 0.11);
    m.cull = pc.CULLFACE_NONE;
    m.twoSidedLighting = true;
    m.setParameter("riderCoats[0]", coats.flatMap(linear));
    m.setParameter("riderManes[0]", manes.flatMap(linear));
    m.setParameter("riderBlue", linear(look.blue));
    m.setParameter("riderRed", linear(look.red));
    m.setParameter("riderDust", linear(look.dust));
    m.setParameter("riderPoses", this.poses);
    setMaterialChunk(m, "transformInstancingVS", riderInstancingVS);
    setMaterialChunk(m, "transformVS", riderTransformVS);
    setMaterialChunk(m, "normalVS", riderNormalVS);
    setMaterialChunk(m, "diffusePS", riderDiffusePS);
    "abcd".split("").forEach((row, i) => m.setAttribute(`rider_${row}`, semantics[i]));
    m.setAttribute("rider_skin", pc.SEMANTIC_ATTR8);
    m.update();
    return m;
  }
  private mesh(s: SkinnedMesh) {
    const m = new pc.Mesh(this.app.graphicsDevice);
    m.setPositions(s.positions);
    m.setNormals(s.normals);
    m.setColors(s.colors);
    m.setUvs(0, s.uvs);
    m.setVertexStream(pc.SEMANTIC_ATTR8, s.skin, 4);
    m.setIndices(s.indices);
    m.update(pc.PRIMITIVE_TRIANGLES);
    m.incRefCount();
    this.meshes.push(m);
    return m;
  }
  private bucket(mesh: pc.Mesh, shadow: boolean): Bucket {
    const device = this.app.graphicsDevice,
      node = new pc.Entity("riders"),
      instance = new pc.MeshInstance(mesh, this.material, node),
      format = new pc.VertexFormat(
        device,
        semantics.map((semantic) => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })),
      ),
      buffer = new pc.VertexBuffer(device, format, this.capacity, { usage: pc.BUFFER_DYNAMIC });
    this.root.addChild(node);
    instance.setInstancing(buffer);
    instance.instancingCount = 0;
    if (shadow) {
      instance.castShadow = true;
      instance.shadowCascadeMask = nearCascades;
      instance.aabb = this.cast;
      this.app.scene.layers.getLayerById(pc.LAYERID_WORLD)!.addShadowCasters([instance]);
    } else {
      instance.castShadow = false;
      node.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: true });
    }
    return { instance, buffer, data: new Float32Array(this.capacity * riderStride), count: 0, shadow };
  }

  /** Starts a frame, seen from here. */
  begin(seconds: number, eye: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }) {
    const reach = ridersRules.shadow + 3;
    this.cast.center.set(eye.x, eye.y - 1, eye.z);
    this.cast.halfExtents.set(reach, 7, reach);
    for (const b of Object.values(this.buckets)) if (b.shadow) b.instance.aabb = this.cast;
    this.seconds = seconds % 600;
    for (const b of Object.values(this.buckets)) b.count = 0;
  }
  /** One more to draw, this far from the eye; `seen` false when he is behind it and only his shadow could show. */
  add(m: Mounted, distance: number, seen = true) {
    if (m.afoot) {
      if (seen) this.write(this.buckets.gunner, m);
      return;
    }
    const detail = distance < ridersRules.near ? "near" : distance < ridersRules.mid ? "mid" : "far";
    if (seen) {
      if (m.horse) this.write(this.buckets[`horse-${detail}`], m);
      const slot: Slot = detail === "near" ? `rider-near-${Math.floor(m.own * 13) % riderFaces}` : `rider-${detail}`;
      if (m.rider) this.write(this.buckets[slot], m);
    }
    if (this.shadows && distance < ridersRules.shadow) {
      if (m.horse) this.write(this.buckets["horse-shadow"], m);
      if (m.rider) this.write(this.buckets["rider-shadow"], m.bare ? { ...m, bare: false } : m);
    }
  }
  private write(b: Bucket, m: Mounted) {
    if (b.count >= this.capacity) return;
    const d = b.data,
      o = b.count++ * riderStride;
    d[o] = m.x;
    d[o + 1] = m.y;
    d[o + 2] = m.z;
    d[o + 3] = m.yaw;
    d[o + 4] = m.pitch;
    d[o + 5] = m.lean;
    d[o + 6] = m.size;
    d[o + 7] = m.own;
    d[o + 8] = m.row;
    d[o + 9] = m.from;
    d[o + 10] = m.blend;
    d[o + 11] = m.riderRow;
    d[o + 12] = m.coat;
    d[o + 13] = (m.ours ? 1 : 0) + (m.bare ? 2 : 0);
    d[o + 14] = m.blow;
    d[o + 15] = this.seconds;
  }
  end() {
    for (const b of Object.values(this.buckets)) {
      b.instance.instancingCount = b.count;
      b.instance.visible = b.count > 0;
      uploadInstances(b.buffer, b.data, b.count);
    }
  }
  drawn() {
    return Object.fromEntries(Object.entries(this.buckets).map(([slot, b]) => [slot, b.instance.instancingCount]));
  }
  destroy() {
    const layer = this.app.scene.layers.getLayerById(pc.LAYERID_WORLD);
    for (const b of Object.values(this.buckets)) {
      if (b.shadow) {
        layer?.removeShadowCasters([b.instance]);
        b.instance.destroy();
      }
      b.buffer.destroy();
    }
    this.root.destroy();
    for (const m of this.meshes) {
      m.decRefCount();
      m.destroy();
    }
    this.poses.destroy();
    this.material.destroy();
  }
}
