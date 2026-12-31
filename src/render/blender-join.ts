// A Blender gun comes in five surfaces (art/finish.py). Drawn one by one they
// cost a draw call each, for every part that moves. So all its metal is drawn
// as one, on the steel's own maps, with each metal's colour laid on the
// corners; only wood keeps a surface to itself.
import type { GlbPart } from "../glb-read";
import type { MeshNumbers } from "./materials";

export type GunSurface = "walnut" | "steel";
/** How much brighter than its sheet of blued steel each metal is, which the poster would print pale at its own lightness (src/weapon-surfaces.ts), red, green and blue. */
export const metals: Record<string, readonly [number, number, number]> = {
  steel: [0.55, 0.57, 0.62],
  dark: [0.36, 0.36, 0.38],
  edge: [3.8, 4, 3.5],
  brass: [11.7, 7.4, 1.8],
  // Paint and cloth on what is thrown (art/explosives.py).
  olive: [1.44, 2.09, 0.52],
  "field grey": [3.02, 3.63, 2.73],
  iron: [1.21, 1.12, 0.88],
  tin: [9.1, 8.8, 3.5],
  cord: [11.7, 10.4, 3.5],
  green: [2.2, 4.3, 1.64],
};
/** The shader takes no corner brighter than 1, so the metal is lifted to its brightest and the corners are lowered to match. */
export const metalPeak = [11.7, 7.4, 3.5] as const;
export const surfaceOf = (material: string): GunSurface => (material === "walnut" ? "walnut" : "steel");

/** Moves a part along the gun: a bayonet to the muzzle. */
export const shifted = (part: GlbPart, y: number, z: number): GlbPart => {
  const positions = part.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    positions[i + 1] += y;
    positions[i + 2] += z;
  }
  return { ...part, positions };
};

/** The pieces that share a surface as one mesh. */
export function joined(parts: readonly GlbPart[]): MeshNumbers {
  const size = (of: (p: GlbPart) => ArrayLike<number>) => parts.reduce((n, p) => n + of(p).length, 0);
  const positions = new Float32Array(size((p) => p.positions)),
    normals = new Float32Array(positions.length),
    uvs = new Float32Array(size((p) => p.uvs)),
    colors = new Float32Array(size((p) => p.colors)),
    indices = new Uint32Array(size((p) => p.indices));
  let first = 0,
    at = 0;
  for (const p of parts) {
    positions.set(p.positions, first * 3);
    normals.set(p.normals, first * 3);
    uvs.set(p.uvs, first * 2);
    const tint = p.material === "walnut" ? [1, 1, 1] : (metals[p.material] ?? metals.steel).map((v, i) => v / metalPeak[i]);
    for (let i = 0; i < p.colors.length; i++) colors[first * 4 + i] = p.colors[i] * (i % 4 < 3 ? tint[i % 4] : 1);
    for (let i = 0; i < p.indices.length; i++) indices[at + i] = p.indices[i] + first;
    first += p.positions.length / 3;
    at += p.indices.length;
  }
  return { positions, normals, uvs, colors, indices };
}
