// Side-on pictures of the weapons for the class menu. Every gun made in Blender
// has one drawn ahead (src/gun-pictures.ts). The rest, the training ground's,
// are drawn here from the part lists in src/weapon-design.ts, once per weapon
// into a 2D canvas: no WebGL context, and a few milliseconds per picture.
import { gunPicture } from "./gun-pictures";
import { publicAsset } from "./public-assets";
import { rifleGeometry, type RiflePart } from "./rifle-geometry";
import { weaponDesign } from "./weapon-design";
import type { WeaponKind } from "./weapons";

type V = [number, number, number];
const tints: Record<string, V> = {
  walnut: [94, 59, 34],
  dark: [19, 21, 23],
  edge: [111, 113, 110],
  steel: [44, 47, 51],
  brass: [160, 122, 60],
};

function rotate([x, y, z]: V, angles: V): V {
  for (let axis = 0; axis < 3; axis++) {
    const a = (angles[axis] * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    if (axis === 0) [y, z] = [y * c - z * s, y * s + z * c];
    else if (axis === 1) [x, z] = [x * c + z * s, -x * s + z * c];
    else [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/** Every part of a weapon as the world sees it, with the action closed. */
export function weaponParts(kind: WeaponKind, id: string): RiflePart[] | undefined {
  const d = weaponDesign({ weapon: kind, weaponId: id });
  if (!d) return undefined;
  const parts: RiflePart[] = [
    ...d.parts,
    d.magazine,
    ...d.actionParts.map((p) => ({ ...p, at: p.at.map((v, i) => v + d.actionOrigin[i]) as V })),
  ];
  // Marksman rifles carry their telescopic sight (drawn by the renderer apart from the design).
  if (id.startsWith("Scoped")) {
    parts.push({
      name: "scope",
      shape: "shroud",
      at: [-0.035, 0.18, -0.03],
      size: [0.065, 0.4, 0.065],
      tint: "steel",
      rotation: [90, 0, 0],
    });
    for (const z of [-0.14, 0.09]) {
      parts.push({ name: "scope mounting foot", shape: "buttplate", at: [-0.035, 0.103, z], size: [0.035, 0.075, 0.04], tint: "steel" });
      parts.push({
        name: "scope mounting ring",
        shape: "band",
        at: [-0.035, 0.16, z],
        size: [0.085, 0.035, 0.085],
        tint: "steel",
        rotation: [90, 0, 0],
      });
    }
  }
  return parts;
}

export interface Triangle {
  points: [number, number][];
  depth: number;
  color: string;
}
/** The weapon's triangles projected side-on, muzzle to the right, sorted far to near. */
const triangleCache = new Map<string, Triangle[]>();
export function weaponTriangles(kind: WeaponKind, id: string, facing = -1): Triangle[] {
  const key = `${kind}:${id}:${facing}`,
    cached = triangleCache.get(key);
  if (cached) return cached;
  const parts = weaponParts(kind, id);
  if (!parts) return [];
  const meshes = new Map<string, ReturnType<typeof rifleGeometry>>();
  const triangles: Triangle[] = [];
  for (const p of parts) {
    let mesh = meshes.get(p.shape);
    if (!mesh) meshes.set(p.shape, (mesh = rifleGeometry(p.shape, "world")));
    const base = tints[p.tint] ?? tints.steel;
    const projected: V[] = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const v = rotate(
        [mesh.positions[i] * p.size[0], mesh.positions[i + 1] * p.size[1], mesh.positions[i + 2] * p.size[2]],
        p.rotation ?? [0, 0, 0],
      );
      const x = v[0] + p.at[0],
        y = v[1] + p.at[1],
        z = v[2] + p.at[2];
      // Seen from the weapon's left, a little from above.
      projected.push([-z * 0.97 + x * 0.2, -y + x * 0.1 + z * 0.02, x * 0.97 + z * 0.2 + y * 0.05]);
    }
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const ids = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
      const [a, b, c] = ids.map((n) => projected[n]);
      // Faces turned away are hidden behind the near ones anyway; slivers under a pixel add nothing.
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area * facing <= 2e-6) continue;
      const n = rotate([0, 1, 2].map((k) => mesh.normals[ids[0] * 3 + k] / p.size[k]) as V, p.rotation ?? [0, 0, 0]);
      const len = Math.hypot(...n) || 1;
      const light = Math.max(0, (n[0] * 0.45 + n[1] * 0.8 + n[2] * 0.2) / len);
      const shade = 0.38 + 0.62 * light + (light > 0.92 ? 0.18 : 0);
      triangles.push({
        points: [a, b, c].map((v) => [v[0], v[1]] as [number, number]),
        depth: (a[2] + b[2] + c[2]) / 3,
        color: `rgb(${base.map((v) => Math.min(255, Math.round(v * shade))).join(",")})`,
      });
    }
  }
  triangles.sort((a, b) => a.depth - b.depth);
  triangleCache.set(key, triangles);
  return triangles;
}

const pictures = new Map<string, string>();
/** Off while a page is made that nobody will see: the kits there keep their plain icons. */
export const weaponPictures = { wanted: true };
/**
 * The address of a transparent picture of the weapon, fitted to
 * `width`×`height` with the same scale for every weapon at that size (so a
 * pistol looks small next to a rifle), or undefined when the game has no
 * model for it.
 */
export function weaponPicture(kind: WeaponKind, id: string, width = 520, height = 170, metresAcross = 1.9): string | undefined {
  const key = `${kind}:${id}:${width}x${height}:${metresAcross}`;
  if (pictures.has(key)) return pictures.get(key);
  if (!weaponPictures.wanted) return undefined;
  const ahead = gunPicture(id, metresAcross < 0.5);
  if (ahead) return publicAsset(ahead);
  const triangles = weaponTriangles(kind, id);
  if (!triangles.length || typeof document === "undefined") return undefined;
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const t of triangles)
    for (const [x, y] of t.points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  const pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  // Read back at once: a canvas on the graphics card would stop the page for each.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  // One scale for every weapon; shrink only what would not fit.
  const scale = Math.min(width / metresAcross, (width * 0.94) / (maxX - minX), (height * 0.9) / (maxY - minY)) * pixelRatio;
  const ox = canvas.width / 2 - ((minX + maxX) / 2) * scale,
    oy = canvas.height / 2 - ((minY + maxY) / 2) * scale;
  ctx.lineJoin = "round";
  ctx.lineWidth = 0.6 * pixelRatio;
  for (const t of triangles) {
    ctx.beginPath();
    t.points.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * scale, oy + y * scale) : ctx.moveTo(ox + x * scale, oy + y * scale)));
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = t.color;
    ctx.fill();
    ctx.stroke();
  }
  const url = canvas.toDataURL("image/png");
  pictures.set(key, url);
  return url;
}
