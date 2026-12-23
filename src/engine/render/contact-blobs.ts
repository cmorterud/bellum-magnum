import * as pc from "playcanvas";
import { uploadUsed } from "./used-upload";

// Contact blobs (visual upgrades idea 8): a soft dark shadow on the ground
// under each standing soldier and tank where its real shadow has ended, so
// distant men do not seem to float. One instanced draw for all of them; each
// grows in over a short band of distance as the real shadow ends: for tanks
// the sun's shadow distance, for soldiers the stand-in switch (stand-ins cast
// no shadow, and full soldiers cast only in the near cascades,
// src/detail-budget.ts). A soldier's blob is stretched away from the sun, as
// long as a man's shadow would be at that sun height, within a cap.

export const contactBlobRules = {
  soldier: 0.55,
  prone: [0.45, 1.05] as const,
  tank: 3.4,
  lift: 0.04,
  fadeFrom: 0.72,
  opacity: 0.55,
  // A soldier's cast shadow: his height, the longest reach drawn (metres,
  // past which the soft ellipse reads as a smear), and its width against
  // the round blob's.
  standingHeight: 1.7,
  maxReach: 3.4,
  castWidth: 0.75,
};

// fadeFrom/fadeTo: this caster's own band (metres from the eye) over which
// its blob grows in; without them, the shadow distance's band. height: how
// tall it stands, to stretch its blob away from the sun.
export type BlobCaster = {
  x: number;
  z: number;
  y: number;
  yaw: number;
  radius: number;
  length?: number;
  fadeFrom?: number;
  fadeTo?: number;
  height?: number;
};

// How much of a blob shows at a distance from the eye: 0 inside the shadow
// distance's fade-in band, 1 past the shadow distance.
export const blobGrowth = (
  distance: number,
  shadowDistance: number,
  from = shadowDistance * contactBlobRules.fadeFrom,
  to = shadowDistance,
) => Math.max(0, Math.min(1, (distance - from) / Math.max(0.5, to - from)));

// The ground shadow of something `height` tall under a light travelling
// along `sun` (normalised, pointing down): how far it reaches past the
// caster's feet and the heading of that reach (radians about +y, the way a
// PlayCanvas rotation turns local +z). No reach with the light overhead or
// under the horizon.
export function castReach(height: number, sun: { x: number; y: number; z: number }) {
  const ground = Math.hypot(sun.x, sun.z);
  if (sun.y >= -0.02 || ground < 1e-4) return { reach: 0, heading: 0 };
  return { reach: Math.min(contactBlobRules.maxReach, (height * ground) / -sun.y), heading: Math.atan2(sun.x, sun.z) };
}

function blobTexture(device: pc.GraphicsDevice) {
  const size = 32,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - d) ** 1.6;
      data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
    }
  const texture = new pc.Texture(device, {
    name: "contact blob",
    width: size,
    height: size,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
  });
  (texture.lock() as Uint8Array).set(data);
  texture.unlock();
  return texture;
}

export class ContactBlobs {
  private data: Float32Array;
  private buffer: pc.VertexBuffer;
  private instance: pc.MeshInstance;
  private matrix = new pc.Mat4();
  private rotation = new pc.Quat();
  private position = new pc.Vec3();
  private scale = new pc.Vec3();
  count = 0;
  constructor(
    app: pc.AppBase,
    parent: pc.Entity,
    readonly capacity = 320,
  ) {
    const device = app.graphicsDevice;
    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color(0, 0, 0);
    material.emissive = new pc.Color(0, 0, 0);
    material.useLighting = false;
    material.useSkybox = false;
    material.opacityMap = blobTexture(device);
    material.opacityMapChannel = "a";
    material.opacity = contactBlobRules.opacity;
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
    material.update();
    const mesh = pc.Mesh.fromGeometry(device, new pc.PlaneGeometry({ halfExtents: new pc.Vec2(0.5, 0.5) }));
    this.data = new Float32Array(capacity * 16);
    this.buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), capacity, {
      usage: pc.BUFFER_DYNAMIC,
      data: this.data,
    });
    const entity = new pc.Entity("contact blobs");
    parent.addChild(entity);
    this.instance = new pc.MeshInstance(mesh, material, entity);
    this.instance.setInstancing(this.buffer);
    this.instance.instancingCount = 0;
    this.instance.cull = false;
    this.instance.castShadow = false;
    entity.addComponent("render", { meshInstances: [this.instance], castShadows: false, receiveShadows: false });
  }
  // Writes the blobs for this frame; casters inside their fade band get none.
  // `sun` is the direction the sunlight travels.
  draw(casters: Iterable<BlobCaster>, eye: { x: number; z: number }, shadowDistance: number, sun?: { x: number; y: number; z: number }) {
    let n = 0;
    for (const c of casters) {
      if (n >= this.capacity) break;
      const grow = blobGrowth(Math.hypot(c.x - eye.x, c.z - eye.z), shadowDistance, c.fadeFrom, c.fadeTo);
      if (grow <= 0) continue;
      const cast = c.height && sun ? castReach(c.height, sun) : undefined;
      if (cast && cast.reach > c.radius) {
        // Stretched from under his feet away from the sun.
        const w = c.radius * 2 * contactBlobRules.castWidth * grow,
          l = (cast.reach + c.radius) * grow,
          half = cast.reach / 2;
        this.rotation.setFromAxisAngle(pc.Vec3.UP, (cast.heading * 180) / Math.PI);
        this.matrix.setTRS(
          this.position.set(c.x + Math.sin(cast.heading) * half, c.y + contactBlobRules.lift, c.z + Math.cos(cast.heading) * half),
          this.rotation,
          this.scale.set(w, 1, l),
        );
      } else {
        const w = c.radius * 2 * grow,
          l = (c.length ?? c.radius) * 2 * grow;
        // Game headings face (sin yaw, -cos yaw); a plane runs its length along local z.
        this.rotation.setFromAxisAngle(pc.Vec3.UP, (-c.yaw * 180) / Math.PI);
        this.matrix.setTRS(this.position.set(c.x, c.y + contactBlobRules.lift, c.z), this.rotation, this.scale.set(w, 1, l));
      }
      this.data.set(this.matrix.data, n * 16);
      n++;
    }
    this.count = n;
    this.instance.instancingCount = n;
    this.instance.visible = n > 0;
    uploadUsed(this.buffer, n);
  }
}
