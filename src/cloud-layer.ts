import * as pc from "playcanvas";
import type { MapLook } from "./map-look";

// Drifting clouds and their shadows (visual upgrades idea 7).
//
// The generated sky (src/sky.ts) paints its clouds into a cubemap that only
// changes when the sun climbs, so the sky never moved. A single large sheet
// high over the map, textured with tiling cloud noise and slid along the
// map's wind, gives it motion: one draw, sky pixels only, no lighting.
//
// The same noise, sampled at the ground's world position, dims the ground a
// little where a cloud passes over the sun (shadow cast along the sun's
// direction to the sheet's height). Ground only, and only on Medium and High
// (a uniform: `cloud_shadow` = 0 on Low), so the cost is one texture read on
// ground pixels. `?clouds=0` turns both off.

export const cloudRules = { height: 160, tile: 300, speed: 4, shadow: 0.16, opacity: 0.55 };

export const cloudsEnabled = () =>
  typeof location === "undefined" || new URLSearchParams(location.search).get("clouds") !== "0";

// How many clouds a map's sky carries decides the sheet's coverage; skies
// that are clear or night ones get none.
export const cloudCoverFor = (look: MapLook, night: boolean, sky: boolean) =>
  night || sky ? 0 : Math.max(0, Math.min(1, look.sky.clouds));

// Tiling fractal noise (value noise on a wrapping lattice), alpha = cloud.
export function cloudPixels(size = 256, cover = 0.6) {
  const data = new Uint8Array(size * size * 4);
  const hash = (x: number, y: number, p: number) => { const v = Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (u: number, v: number, p: number) => {
    const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, p), b = hash(ix + 1, iy, p), c = hash(ix, iy + 1, p), d = hash(ix + 1, iy + 1, p);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const threshold = 1 - cover * 0.75;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const n = noise(u, v, 4) * 0.5 + noise(u, v, 8) * 0.25 + noise(u, v, 16) * 0.15 + noise(u, v, 32) * 0.1;
    const a = Math.max(0, Math.min(1, (n - threshold) / 0.22));
    data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
  }
  return data;
}

// Ground shade: a diffuse-chunk snippet for the earth material, which
// multiplies the ground's albedo by it.
export const cloudShadowGLSL = `
uniform sampler2D cloud_map;
// xy: offset of the cloud sheet in tiles; z: 1 / tile size; w: strength.
uniform vec4 cloud_shadow;
// xz: horizontal shift per metre of height along the sun's ray; y: sheet height.
uniform vec3 cloud_sun;
float cloudShade() {
  if (cloud_shadow.w <= 0.0) return 1.0;
  vec2 at = vPositionW.xz + cloud_sun.xz * (cloud_sun.y - vPositionW.y);
  return 1.0 - cloud_shadow.w * texture2D(cloud_map, at * cloud_shadow.z + cloud_shadow.xy).a;
}
`;

export function cloudTexture(device: pc.GraphicsDevice, cover: number) {
  const size = 256;
  const texture = new pc.Texture(device, { name: "cloud layer", width: size, height: size, format: pc.PIXELFORMAT_RGBA8, mipmaps: true,
    addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR });
  (texture.lock() as Uint8Array).set(cloudPixels(size, cover));
  texture.unlock();
  return texture;
}

export class CloudLayer {
  readonly entity: pc.Entity;
  private material: pc.StandardMaterial;
  private shadow = new Float32Array(4);
  private sun = new Float32Array(3);
  readonly height: number;
  private radius: number;
  constructor(app: pc.AppBase, parent: pc.Entity, look: MapLook, readonly texture: pc.Texture, farClip: number) {
    // Half the far clip up (at most 160 m), so the disc's visible reach is wide.
    this.height = Math.min(cloudRules.height, farClip * 0.5);
    this.radius = Math.sqrt(farClip * farClip - this.height * this.height) * 0.95;
    const device = app.graphicsDevice;
    const m = this.material = new pc.StandardMaterial();
    m.useLighting = false;
    m.useSkybox = false;
    m.useFog = false;
    m.diffuse = new pc.Color(0, 0, 0);
    m.emissive = new pc.Color().fromString(look.sky.cloud);
    m.emissiveIntensity = 1.15;
    m.opacityMap = this.texture;
    m.opacityMapChannel = "a";
    m.opacity = cloudRules.opacity;
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    // A disc whose UVs count tiles from its centre, so a texel's place in the
    // world is the disc's position plus its UV times the tile. It reaches
    // just inside the camera's far clip and fades out toward its rim, so its
    // edge melts into the painted sky instead of cutting an arc across it.
    const r = this.radius, t = cloudRules.tile, positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
    const rings = [0, 0.35, 0.6, 0.8, 1], segments = 32;
    positions.push(0, 0, 0); uvs.push(0, 0); colors.push(1, 1, 1, 1);
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < segments; i++) {
      const a = i / segments * Math.PI * 2, x = Math.cos(a) * rings[k] * r, z = Math.sin(a) * rings[k] * r;
      positions.push(x, 0, z); uvs.push(x / t, z / t);
      colors.push(1, 1, 1, 1 - Math.max(0, Math.min(1, (rings[k] - 0.5) / 0.5)) ** 1.5);
    }
    for (let i = 0; i < segments; i++) indices.push(0, 1 + i, 1 + (i + 1) % segments);
    for (let k = 1; k < rings.length - 1; k++) for (let i = 0; i < segments; i++) {
      const a = 1 + (k - 1) * segments + i, b = 1 + (k - 1) * segments + (i + 1) % segments;
      indices.push(a, a + segments, b + segments, a, b + segments, b);
    }
    const mesh = new pc.Mesh(device);
    mesh.setPositions(positions);
    mesh.setNormals(positions.map((_, i) => (i % 3 === 1 ? -1 : 0)));
    mesh.setUvs(0, uvs);
    mesh.setColors(colors);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    this.entity = new pc.Entity("cloud layer");
    const instance = new pc.MeshInstance(mesh, m, this.entity);
    instance.cull = false;
    this.entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    parent.addChild(this.entity);
  }
  // Slides the sheet along the wind, keeps it over the eye, sets the ground's shade.
  update(seconds: number, wind: { x: number; z: number }, eye: pc.Vec3, sunToward: pc.Vec3, groundShade: boolean, device: pc.GraphicsDevice) {
    const tile = cloudRules.tile, dx = wind.x * cloudRules.speed * seconds % tile, dz = wind.z * cloudRules.speed * seconds % tile;
    // Whole tiles toward the eye plus the drift: the texture moves only with the wind.
    const px = Math.round((eye.x - dx) / tile) * tile + dx, pz = Math.round((eye.z - dz) / tile) * tile + dz;
    this.entity.setPosition(px, this.height, pz);
    this.shadow[0] = ((-px / tile) % 1 + 1) % 1; this.shadow[1] = ((-pz / tile) % 1 + 1) % 1;
    this.shadow[2] = 1 / tile; this.shadow[3] = groundShade ? cloudRules.shadow : 0;
    const up = Math.max(0.15, sunToward.y);
    this.sun[0] = sunToward.x / up; this.sun[1] = this.height; this.sun[2] = sunToward.z / up;
    device.scope.resolve("cloud_shadow").setValue(this.shadow);
    device.scope.resolve("cloud_sun").setValue(this.sun);
  }
}
