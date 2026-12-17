// Shared neutral surface atlas: vertex/material tint supplies faction colors.
// Eight padded tiles keep uniforms, skin and equipment on one corpse material.
export const modelSurfaces = ["cloth", "webbing", "leather", "skin", "metal", "walnut", "steel", "solid"] as const;
export type ModelSurface = (typeof modelSurfaces)[number];
export const modelAtlasSize = { width: 1024, height: 512 };
const tileSize = modelAtlasSize.width / 4;
export function modelUV(u: number, v: number, surface: ModelSurface): [number, number] {
  const tile = modelSurfaces.indexOf(surface),
    pad = 3 / 128;
  return [((tile % 4) + pad + u * (1 - 2 * pad)) / 4, (Math.floor(tile / 4) + pad + v * (1 - 2 * pad)) / 2];
}
export function modelSurfaceFor(name: string): ModelSurface {
  if (/eye|cartridge|recognition|armband|brow|moustache/.test(name)) return "solid";
  if (/helmet|button|buckle|canister|mess tin|gamelle|rivet|badge/.test(name)) return "metal";
  if (/helve|haft/.test(name)) return "walnut";
  if (/hand|head|nose|ear|chin|neck|wrist|\blip\b/.test(name)) return "skin";
  if (/boot|pouch|strap|flap|scabbard|spade|peak/.test(name)) return "leather";
  if (/belt|pack|blanket|webbing|bag|bottle|canteen|sling|carrier/.test(name)) return "webbing";
  return "cloth";
}
// Tileable value noise on a period-`cells` lattice, so each tile wraps
// round a part without a seam.
const lattice = (() => {
  const t = new Float32Array(256 * 256);
  for (let i = 0; i < t.length; i++) {
    const n = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    t[i] = n - Math.floor(n);
  }
  return t;
})();
function noise(u: number, v: number, cells: number, seed: number) {
  const ox = (seed * 37) & 255,
    oy = (seed * 59) & 255,
    x = u * cells,
    y = v * cells,
    ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const x0 = ((((ix % cells) + cells) % cells) + ox) & 255,
    x1 = (((((ix + 1) % cells) + cells) % cells) + ox) & 255,
    y0 = (((((iy % cells) + cells) % cells) + oy) & 255) << 8,
    y1 = ((((((iy + 1) % cells) + cells) % cells) + oy) & 255) << 8;
  const a = lattice[y0 + x0],
    b = lattice[y0 + x1],
    c = lattice[y1 + x0],
    d = lattice[y1 + x1],
    sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (u: number, v: number, cells: number, seed: number) =>
  (noise(u, v, cells, seed) * 4 + noise(u, v, cells * 2, seed + 1) * 2 + noise(u, v, cells * 4, seed + 2)) / 7;
// Shared neutral surface atlas: vertex/material tint supplies faction colors.
// Eight padded 256 px tiles keep uniforms, skin and equipment on one corpse
// material. Each is a height field (weave, grain, creases, dents), its
// shade and its shine:
// - cloth: wool serge twill with fibre fuzz, darker seams and worn, soiled patches;
// - webbing: ribbed cotton webbing; leather: creased, scuffed hide with stitched edges;
// - skin: faint pores and blotching; metal: stippled matt paint, dents and chips.
export function modelSurfaceAtlas() {
  const { width, height } = modelAtlasSize,
    T = tileSize,
    diffuse = new Uint8Array(width * height * 4),
    normal = new Uint8Array(diffuse.length),
    gloss = new Uint8Array(diffuse.length);
  const hash = (x: number, y: number) => lattice[(Math.floor(y) & 255) * 256 + (Math.floor(x * 1.618 + y * 0.37) & 255)];
  const field = new Float32Array((T + 2) * (T + 2));
  for (const [tile, kind] of modelSurfaces.entries()) {
    const cloth = kind === "cloth" || kind === "webbing",
      skin = kind === "skin",
      wood = kind === "walnut";
    // Height and shade over the tile, with a one-texel wrapped border for the normals.
    const heightAt = (x: number, y: number) => {
      const u = (((x % T) + T) % T) / T,
        v = (((y % T) + T) % T) / T;
      if (kind === "cloth") {
        const twill = Math.sin(((x + y) * Math.PI) / 2.5) * 0.5 + 0.5,
          fuzz = hash(x * 0.7, y * 1.3);
        return twill * 0.55 + fuzz * 0.25 + fbm(u, v, 8, 3) * 0.6;
      }
      if (kind === "webbing") {
        const rib = Math.abs(Math.sin((y * Math.PI) / 3)),
          weft = Math.sin((x * Math.PI) / 2) * 0.5 + 0.5;
        return rib * 0.7 + weft * 0.2 + hash(x, y) * 0.15;
      }
      if (kind === "leather") {
        const crease = 1 - Math.abs(fbm(u, v, 6, 11) * 2 - 1);
        return fbm(u, v, 24, 5) * 0.5 - crease ** 6 * 0.9 + hash(x, y) * 0.12;
      }
      if (skin) return fbm(u, v, 32, 7) * 0.4 + hash(x, y) * 0.12;
      if (kind === "metal") {
        const dent = fbm(u, v, 4, 13);
        return dent * 0.8 + hash(x, y) * 0.18;
      }
      if (wood) return Math.sin(u * 73 + Math.sin(v * 6.28) * 2 + Math.sin(u * 17 + v * 5)) * 0.5;
      return kind === "steel" ? hash(x, y) * 0.2 : 0;
    };
    for (let y = -1; y <= T; y++) for (let x = -1; x <= T; x++) field[(y + 1) * (T + 2) + x + 1] = heightAt(x, y);
    const bump = cloth
      ? kind === "webbing"
        ? 0.09
        : 0.07
      : skin
        ? 0.012
        : wood
          ? 0.035
          : kind === "leather"
            ? 0.05
            : kind === "metal"
              ? 0.03
              : 0.018;
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const u = x / T,
          v = y / T,
          noiseV = hash(x, y),
          hgt = field[(y + 1) * (T + 2) + x + 1];
        const seam = Math.exp(-(Math.min(u, 1 - u) ** 2) * 650),
          wear = Math.exp(-(Math.min(v, 1 - v) ** 2) * 190);
        const blotch = cloth || skin ? fbm(u, v, 4, 21) : 0.5,
          soil = cloth ? Math.max(0, fbm(u, v, 3, 31) - 0.55) * 2.2 : 0;
        let shade = 1,
          shine = 30;
        if (kind === "solid") {
          shade = 1;
          shine = 30;
        } else if (kind === "cloth") {
          shade = 0.86 + hgt * 0.05 - seam * 0.1 - soil * 0.07 + (blotch - 0.5) * 0.06;
          shine = 18 + hgt * 8;
        } else if (kind === "webbing") {
          shade = 0.86 + hgt * 0.06 - seam * 0.08 - soil * 0.06;
          shine = 22;
        } else if (kind === "leather") {
          const stitch = Math.min(u, 1 - u) < 0.06 && Math.min(u, 1 - u) > 0.035 && y % 6 < 3 ? -0.12 : 0,
            scuff = Math.max(0, fbm(u, v, 10, 17) - 0.62) * 1.4;
          shade = 0.82 + hgt * 0.05 + scuff * 0.1 + stitch + wear * 0.06;
          shine = 40 + scuff * 45 - Math.max(0, -hgt) * 25;
        } else if (skin) {
          shade = 0.95 + (blotch - 0.5) * 0.05 + noiseV * 0.02;
          shine = 30 + (1 - blotch) * 14;
        } else if (wood) {
          const grain = hgt * 2;
          shade = 0.79 + grain * 0.11 + noiseV * 0.04;
          shine = 65;
        } else if (kind === "metal") {
          const chip = fbm(u, v, 16, 41) > 0.74 ? 1 : 0;
          shade = 0.84 + noiseV * 0.05 + (hgt - 0.4) * 0.06 + chip * 0.1 + wear * 0.05;
          shine = chip ? 150 : 75 + hgt * 30 + wear * 30;
        } else {
          shade = 0.86 + noiseV * 0.04 + wear * 0.075;
          shine = 110 + wear * 40;
        }
        const at = ((Math.floor(tile / 4) * T + y) * width + (tile % 4) * T + x) * 4;
        for (let c = 0; c < 3; c++) diffuse[at + c] = Math.round(Math.min(1, Math.max(0, shade)) * 255);
        diffuse[at + 3] = 255;
        const gx = field[(y + 1) * (T + 2) + x + 2] - field[(y + 1) * (T + 2) + x],
          gy = field[(y + 2) * (T + 2) + x + 1] - field[y * (T + 2) + x + 1];
        normal.set(
          [
            Math.round(Math.max(0, Math.min(255, 128 - gx * bump * 127 * 4))),
            Math.round(Math.max(0, Math.min(255, 128 - gy * bump * 127 * 4))),
            255,
            255,
          ],
          at,
        );
        shine = Math.round(Math.max(0, Math.min(255, shine)));
        gloss.set([shine, shine, shine, 255], at);
      }
  }
  return { diffuse, normal, gloss };
}
