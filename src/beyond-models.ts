// Scenery past a battlefield's edge from models made in Blender (art/far_*.py),
// put together into the one painted mesh the backdrop is drawn as. A model says
// only what each of its parts is, a wall or a roof or a shutter, and how light;
// its colours are given here. Free of the engine. Nothing here collides.
import type { BoxMesh } from "./backdrop";
import type { GlbPart } from "./glb-read";
import { linear } from "./prop-build";

/** What a part is made of, as the scripts in art/ name it. */
export type BeyondStuff = "wall" | "roof" | "trim" | "dark" | "wood" | "heart" | "earth" | "cloth" | "metal" | "paint" | "coal" | "brass";
export type BeyondPaint = Partial<Record<BeyondStuff, string>>;
/** What each is painted where a piece doesn't say. */
export const plainPaint: Readonly<Record<BeyondStuff, string>> = {
  wall: "#6a645a",
  roof: "#4b4e50",
  trim: "#a79e8a",
  dark: "#1c1b1a",
  wood: "#3a3128",
  heart: "#8d7a59",
  earth: "#75684f",
  cloth: "#8b7f66",
  metal: "#2f302d",
  paint: "#565a3e",
  coal: "#35312d",
  brass: "#8a6f3a",
};

/** A model to stand on the land beyond. */
export interface BeyondPiece {
  /** The file it is in, and its name there. */
  file: BeyondFile;
  name: string;
  x: number;
  y: number;
  z: number;
  /** Turned about the upright in radians, as the backdrop's boxes are. */
  yaw?: number;
  /** Tipped over at its foot, about its own z. */
  lean?: number;
  size?: number | readonly [number, number, number];
  paint?: BeyondPaint;
}
export type BeyondFile =
  | "far_ruins"
  | "far_town"
  | "far_guns"
  | "far_balloons"
  | "far_railway"
  | "far_country"
  | "far_desert"
  | "far_sea"
  | "far_stumps"
  | SkylineFile;
/** Each battle fetches only the skyline it shows. */
export type SkylineFile = "skyline_cloth_hall" | "skyline_basilica" | "skyline_mons" | "skyline_douaumont";
export type BeyondModels = (file: BeyondFile) => readonly GlbPart[] | undefined;
export const noBeyondModels: BeyondModels = () => undefined;

/** Adds one to the end of `mesh`. Nothing where its model has not come. */
export function layBeyond(mesh: BoxMesh, models: BeyondModels, piece: BeyondPiece) {
  const { x, y, z, yaw = 0, lean = 0, size = 1, paint } = piece,
    [sx, sy, sz] = typeof size === "number" ? [size, size, size] : size,
    cy = Math.cos(yaw),
    sn = Math.sin(yaw),
    cl = Math.cos(lean),
    sl = Math.sin(lean);
  for (const part of models(piece.file) ?? []) {
    if (part.group !== piece.name) continue;
    const { positions: p, normals: n, colors, indices } = part,
      stuff = part.material as BeyondStuff,
      tint = linear(paint?.[stuff] ?? plainPaint[stuff]),
      first = mesh.positions.length / 3;
    for (let i = 0; i < p.length; i += 3) {
      const ax = p[i] * sx,
        ay = p[i + 1] * sy,
        az = p[i + 2] * sz,
        lx = ax * cl - ay * sl,
        ly = ax * sl + ay * cl;
      mesh.positions.push(x + lx * cy + az * sn, y + ly, z - lx * sn + az * cy);
      const bx = n[i] / sx,
        by = n[i + 1] / sy,
        bz = n[i + 2] / sz,
        l = Math.hypot(bx, by, bz) || 1,
        mx = bx * cl - by * sl,
        my = bx * sl + by * cl;
      mesh.normals.push((mx * cy + bz * sn) / l, my / l, (-mx * sn + bz * cy) / l);
      const shade = colors[(i / 3) * 4];
      mesh.colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade, 1);
    }
    for (const i of indices) mesh.indices.push(first + i);
  }
}
