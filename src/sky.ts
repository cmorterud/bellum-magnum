import { finish, type Work } from "./engine/sliced-work";
import { hexColor as readHex, type MapLook } from "./map-look";

type Vec3 = [number, number, number];
// A sky is half a million texels of the same few colours: each is read once.
const colors = new Map<string, Vec3>();
function hexColor(hex: string): Vec3 {
  let color = colors.get(hex);
  if (!color) colors.set(hex, (color = readHex(hex)));
  return color;
}
// Cubemap faces in PlayCanvas order (+x, -x, +y, -y, +z, -z). u and v run
// from -1 to 1 across the face, v from the top row down.
export function cubeDirection(face: number, u: number, v: number): Vec3 {
  const d: Vec3 =
    face === 0
      ? [1, -v, -u]
      : face === 1
        ? [-1, -v, u]
        : face === 2
          ? [u, 1, v]
          : face === 3
            ? [u, -1, -v]
            : face === 4
              ? [u, -v, 1]
              : [-u, -v, -1];
  const l = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / l, d[1] / l, d[2] / l];
}

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function valueNoise(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy),
    b = hash(ix + 1, iy),
    c = hash(ix, iy + 1),
    d = hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x: number, y: number) =>
  valueNoise(x, y) * 0.5 +
  valueNoise(x * 2.03 + 17, y * 2.03 + 5) * 0.25 +
  valueNoise(x * 4.1 + 3, y * 4.1 + 29) * 0.15 +
  valueNoise(x * 8.3 + 11, y * 8.3 + 7) * 0.1;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// The sky seen in one direction, as sRGB 0-1. At the horizon it is exactly
// the look's horizon (fog) colour, apart from the sun's glow.
// `core` is how much of the sun's own soft disc is painted: none where the
// print draws it flat (src/engine/render/print-look.ts), or two show.
export function skyColor(look: MapLook, dir: Vec3, sun: Vec3, core = 1): Vec3 {
  const zenith = hexColor(look.sky.zenith),
    horizon = hexColor(look.sky.horizon),
    ground = hexColor(look.sky.ground);
  const y = dir[1];
  // Below the horizon is ground bounce. It is never seen past the terrain,
  // but it fills shaded faces, so it stays partway toward the horizon colour.
  if (y < 0) {
    const below = mix(horizon, ground, 0.6 * smooth(0, 0.3, -y)),
      sea = look.cloudSea;
    if (!sea) return below;
    // Cloud tops on a flat layer far below, lit warmer toward the sun and
    // lost in the horizon haze.
    const drop = -y + 0.04,
      n = fbm((dir[0] / drop) * sea.scale, (dir[2] / drop) * sea.scale);
    const toSun = Math.max(0, dir[0] * sun[0] + dir[2] * sun[2]) / Math.max(0.2, Math.hypot(sun[0], sun[2]));
    const cloud = mix(hexColor(sea.shade), hexColor(sea.top), smooth(0.3, 0.72, n) * (0.75 + 0.25 * toSun));
    return mix(horizon, cloud, smooth(0.01, 0.22, -y));
  }
  let c = mix(horizon, zenith, 1 - Math.pow(1 - y, 2.6));
  const facing = Math.max(0, dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2]);
  // Clouds on a flat layer overhead, thinning into haze toward the horizon.
  const lift = y + 0.12,
    px = (dir[0] / lift) * 1.6,
    pz = (dir[2] / lift) * 1.6;
  const n = fbm(px, pz),
    cover = look.sky.clouds;
  const cloud = smooth(1 - cover - 0.05, 1 - cover + 0.35, n) * smooth(0.02, 0.25, y);
  const cloudShade = mix(mix(hexColor(look.sky.cloud), horizon, 0.35), hexColor(look.sky.cloud), 0.6 + 0.4 * facing);
  c = mix(c, cloudShade, cloud * 0.9);
  if (look.moonlit) {
    const clear = 1 - cloud;
    // Stars: one bright texel here and there, more of them away from the moon.
    const cell = 150,
      seed = hash(Math.floor(dir[0] * cell) + Math.floor(dir[1] * cell) * 977, Math.floor(dir[2] * cell));
    if (seed < 0.004 * look.moonlit.stars)
      c = mix(
        c,
        [0.72, 0.8, 0.94],
        clear ** 3 * smooth(0.06, 0.3, y) * (0.12 + 0.8 * (seed / (0.004 * look.moonlit.stars)) ** 3) * (1 - facing ** 8),
      );
    // Thin cloud passes the moon's light and thick cloud stops it: its edges shine, most of all near her.
    const thin = cloud * (1 - cloud) * 4;
    c = mix(c, hexColor(look.moonlit.rim), Math.min(1, thin * (0.1 + 0.75 * facing ** 5) + cloud * 0.18 * facing ** 3));
  }
  // A broad warm glow round the sun and a soft disc, both dimmed by cloud.
  const glow = hexColor(look.sky.glow),
    clear = 1 - cloud * 0.85;
  // Where the print draws the disc, the sky brightens round it instead, so that the print's flat steps ring the
  // sun and not the bright horizon under it, which looked like a second sun setting.
  const near = core * Math.pow(facing, 400) * 0.9 + (1 - core) * Math.pow(facing, 45) * 0.3,
    halo = Math.pow(facing, 6) * 0.35 * (0.4 + 0.6 * clear) + near * clear;
  const lit = (i: number) => Math.min(1, c[i] + (glow[i] - c[i] * 0.4) * halo);
  return [lit(0), lit(1), lit(2)];
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// Six RGBA8 sRGB faces for a sky cubemap. scale multiplies linear radiance,
// so one sky can be stored dimmer and brought back by the scene's intensity.
export function skyCubemapFaces(look: MapLook, sun: Vec3, size = 256, scale = 1, core = 1): Uint8Array[] {
  return finish(skyCubemapFacesWork(look, sun, size, scale, 32, core));
}
// The same faces as a job that yields every `rows` rows (32 by default; a
// mid-match rebake yields more often, to spread itself over frames).
export function* skyCubemapFacesWork(look: MapLook, sun: Vec3, size = 256, scale = 1, rows = 32, core = 1): Work<Uint8Array[]> {
  const faces: Uint8Array[] = [];
  for (let face = 0; face < 6; face++) {
    const data = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j++) {
      if (j % rows === 0) yield "sky";
      for (let i = 0; i < size; i++) {
        // PlayCanvas samples cubemaps with x mirrored; mirror here to match.
        const d = cubeDirection(face, ((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1);
        const c = skyColor(look, [-d[0], d[1], d[2]], sun, core);
        const o = (j * size + i) * 4;
        for (let k = 0; k < 3; k++) data[o + k] = Math.round(Math.min(1, toSrgb(toLinear(c[k]) * scale)) * 255);
        data[o + 3] = 255;
      }
    }
    faces.push(data);
  }
  return faces;
}
