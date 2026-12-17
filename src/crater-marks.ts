import type { Crater } from "./destruction";
import { terrainPatchSize } from "./map";
import type { ImpactMaterial } from "./impact-surface";

// Polish D4: what a fresh crater leaves on the ground around it, painted into
// the ground's vertex colours when a patch is uploaded (no new pass, no new
// draw call), and a short-lived scorch the earth shader draws from a uniform.
//
// Vertex colour alpha is the excavation mask (environment-surface.ts). Values
// above 1 mean "chalk" on chalk country: a spray vertex at 2 is white chalk,
// one at 1 exposed soil, so interpolation from grass leaves a brown fringe
// round thrown chalk, as on the real downs.

export type CraterSoil = "soil" | "mud" | "chalk" | "sand";
export function craterSoil(ground: ImpactMaterial): CraterSoil {
  return ground === "chalk" ? "chalk" : ground === "mud" ? "mud" : ground === "sand" ? "sand" : "soil";
}

export const craterMarkRules = {
  // Spray runs from just inside the rim out to rim * (1 + reach * streak).
  sprayReach: 1.2,
  // Permanent darkening of the bowl and rim (burnt, turned earth).
  scorchDark: 0.3,
  // Thrown soil darkens grass by this much at full spray.
  sprayDark: { soil: 0.2, mud: 0.38, chalk: 0, sand: 0 } as Record<CraterSoil, number>,
  // How much the thrown earth covers the old surface.
  sprayCover: { soil: 0.8, mud: 0.9, chalk: 1, sand: 0.85 } as Record<CraterSoil, number>,
  // Fresh scorch: how many the shader draws and how long they take to fade.
  freshSlots: 8,
  freshSeconds: 60,
  // A grenade's scar is smaller than a shell's but thrown the same way.
  minRadius: 0.8,
};

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// Per crater: its shape's frame and, by angle in that frame, the rim's lobe
// and the strength of the streak thrown that way (tables, so painting a
// patch costs one atan2 per vertex and crater).
const tableSize = 64;
type Marker = {
  cos: number;
  sin: number;
  rx: number;
  rz: number;
  ox: number;
  oz: number;
  rim: Float32Array;
  streak: Float32Array;
  reach2: number;
};
const markers = new WeakMap<Crater, Marker>();
function marker(c: Crater): Marker {
  let m = markers.get(c);
  if (m) return m;
  const r = Math.max(craterMarkRules.minRadius, c.radius),
    shape = c.shape;
  const rim = new Float32Array(tableSize),
    streak = new Float32Array(tableSize);
  const seed = (c.id * 2.399) % (Math.PI * 2);
  for (let i = 0; i < tableSize; i++) {
    const angle = (i / tableSize) * Math.PI * 2 - Math.PI;
    rim[i] = shape ? 1 + shape.roughness * (Math.sin(angle * 3 + shape.phase) + 0.6 * Math.sin(angle * 5 - shape.phase * 0.7)) : 1;
    // Rays of thrown earth reach further than the gaps between them.
    streak[i] = Math.max(
      0,
      Math.min(
        1,
        0.5 + 0.32 * Math.sin(angle * 7 + seed) + 0.22 * Math.sin(angle * 11 - seed * 1.7) + 0.12 * Math.sin(angle * 3 + seed * 0.6),
      ),
    );
  }
  const reach = craterMarkReach(c);
  m = shape
    ? {
        cos: Math.cos(shape.rotation),
        sin: Math.sin(shape.rotation),
        rx: shape.radiusX,
        rz: shape.radiusZ,
        ox: shape.offsetX,
        oz: shape.offsetZ,
        rim,
        streak,
        reach2: reach * reach,
      }
    : { cos: 1, sin: 0, rx: r, rz: r, ox: 0, oz: 0, rim, streak, reach2: reach * reach };
  markers.set(c, m);
  return m;
}
// How far out a crater's spray can reach, in metres from its centre.
export function craterMarkReach(c: Crater) {
  const rim = Math.max(craterMarkRules.minRadius, c.shape?.reach ?? c.radius);
  return rim * (1 + craterMarkRules.sprayReach) + 0.5;
}
// The 8 m patches a crater's spray can touch (a superset of its cut patches).
export function craterMarkPatches(c: Crater) {
  const reach = craterMarkReach(c),
    keys: string[] = [];
  for (let x = Math.floor((c.x - reach) / terrainPatchSize); x <= Math.floor((c.x + reach) / terrainPatchSize); x++)
    for (let z = Math.floor((c.z - reach) / terrainPatchSize); z <= Math.floor((c.z + reach) / terrainPatchSize); z++)
      keys.push(`${x},${z}`);
  return keys;
}

// Spray (0-1) and bowl scorch (0-1) one crater leaves at a point.
const none = { spray: 0, scorch: 0 };
export function craterMark(c: Crater, x: number, z: number) {
  const m = marker(c);
  const dx = x - c.x,
    dz = z - c.z;
  if (dx * dx + dz * dz > m.reach2) return none;
  const px = dx - m.ox,
    pz = dz - m.oz;
  const u = (px * m.cos + pz * m.sin) / m.rx,
    v = (-px * m.sin + pz * m.cos) / m.rz;
  const i = Math.min(tableSize - 1, Math.floor(((Math.atan2(v, u) + Math.PI) / (Math.PI * 2)) * tableSize));
  const q = Math.hypot(u, v) / m.rim[i];
  const outer = 1 + craterMarkRules.sprayReach;
  if (q >= outer) return none;
  const streak = m.streak[i];
  const end = 1.05 + (outer - 1.05) * (0.35 + 0.65 * streak);
  const spray = smooth(0.82, 1.0, q) * (1 - smooth(1.0, end, q)) * (0.6 + 0.4 * streak);
  const scorch = 1 - smooth(0.75, 1.12, q);
  return { spray, scorch };
}

// Bucket craters by patch so painting a patch only visits nearby craters.
export class CraterMarkIndex {
  private byPatch = new Map<string, Crater[]>();
  private seen = new Set<number>();
  add(c: Crater) {
    if (this.seen.has(c.id)) return [];
    this.seen.add(c.id);
    const keys = craterMarkPatches(c);
    for (const key of keys) {
      let list = this.byPatch.get(key);
      if (!list) this.byPatch.set(key, (list = []));
      list.push(c);
    }
    return keys;
  }
  near(patchKey: string) {
    return this.byPatch.get(patchKey);
  }
  clear() {
    this.byPatch.clear();
    this.seen.clear();
  }
}

// Returns colours with the craters' marks painted in, or the input untouched
// when no crater reaches the patch.
export function paintCraterMarks(
  positions: ArrayLike<number>,
  colors: ArrayLike<number>,
  craters: readonly Crater[] | undefined,
  soil: CraterSoil,
  earthShader: boolean,
): ArrayLike<number> {
  if (!craters?.length) return colors;
  const out = Float32Array.from(colors);
  const dark = craterMarkRules.sprayDark[soil],
    cover = craterMarkRules.sprayCover[soil];
  const n = positions.length / 3;
  const near = craters.map((c) => ({ c, reach: craterMarkReach(c) }));
  // Quads repeat their corners; mark each ground point once.
  const memo = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3],
      z = positions[i * 3 + 2];
    // Ground points sit on a quarter-metre grid; 1/64 m keys keep them apart.
    const key = Math.round(x * 64) * 1048576 + Math.round(z * 64);
    let packed = memo.get(key);
    if (packed === undefined) {
      let s = 0,
        b = 0;
      for (const { c, reach } of near) {
        if (Math.abs(x - c.x) > reach || Math.abs(z - c.z) > reach) continue;
        const m = craterMark(c, x, z);
        if (m.spray > s) s = m.spray;
        if (m.scorch > b) b = m.scorch;
      }
      packed = Math.round(s * 1000) * 1024 + Math.round(b * 1000);
      memo.set(key, packed);
    }
    if (!packed) continue;
    const spray = Math.floor(packed / 1024) / 1000,
      scorch = (packed % 1024) / 1000;
    if (spray <= 0.001 && scorch <= 0.001) continue;
    const k = i * 4;
    const shade = (1 - craterMarkRules.scorchDark * scorch) * (1 - dark * spray);
    out[k] *= shade;
    out[k + 1] *= shade;
    out[k + 2] *= shade;
    if (!earthShader) continue;
    // Chalk spray reads as white only at full strength; a fringe is soil.
    const a = out[k + 3];
    if (soil === "chalk") out[k + 3] = Math.max(a, Math.min(2, spray * 3 * cover));
    else out[k + 3] = Math.max(a, Math.min(1, spray * cover));
  }
  return out;
}

// The freshest few craters near the eye, as the shader's uniform: x, z,
// radius, strength (1 when new, 0 once a minute old).
export function freshScorch(
  fresh: readonly { crater: Crater; bornAt: number }[],
  now: number,
  eye: { x: number; z: number },
  out = new Float32Array(craterMarkRules.freshSlots * 4),
) {
  out.fill(0);
  const live = fresh
    .map((f) => ({ ...f, age: now - f.bornAt }))
    .filter((f) => f.age >= 0 && f.age < craterMarkRules.freshSeconds)
    .sort((a, b) => Math.hypot(a.crater.x - eye.x, a.crater.z - eye.z) - Math.hypot(b.crater.x - eye.x, b.crater.z - eye.z))
    .slice(0, craterMarkRules.freshSlots);
  live.forEach((f, i) => {
    const t = f.age / craterMarkRules.freshSeconds;
    out[i * 4] = f.crater.x;
    out[i * 4 + 1] = f.crater.z;
    out[i * 4 + 2] = Math.max(craterMarkRules.minRadius, f.crater.shape?.reach ?? f.crater.radius) * 1.15;
    out[i * 4 + 3] = 1 - t * t * (3 - 2 * t);
  });
  return out;
}
