// Draws what is left of a bay broken in one of the ways made ahead
// (src/wall-presets.ts): the shapes modelled in Blender (art/wall_breaks.py,
// art/timber_breaks.py), in the house's own brick, lime, boards and wallpaper.
// On trial, with `?blender`.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import { wallWeather } from "./broken-masonry";
import { fineFace } from "./engine/render/fine-faces";
import type { GlbPart } from "./glb-read";
import type { Box } from "./map";
import { presetPlan } from "./preset-pieces";
import { rgb, tile, type RGB } from "./wall-faces";

/** The models' names (src/model-files.ts). The page fetches them: the co-op Worker reads this file too, and has none. */
export const presetWallsModels = ["wall_breaks", "timber_breaks"];
let shapes: GlbPart[] | undefined;
/** Until these come, and if they never do, plain blocks stand for what is left of a wall. */
export const usePresetWalls = (models: (GlbPart[] | undefined)[]) => void (shapes = models.flatMap((parts) => parts ?? []));
/** Whether they are here. */
export const presetShapesHere = () => !!shapes?.length;

/** How a panel is painted: the street side, the room side, and the brick where it broke. */
export interface PanelPaint {
  face: { surface: ArchitectureSurface; tint: string };
  inside: { surface: ArchitectureSurface; tint: string };
}
// The paint in the file leaves room for pale edges (art/finish.py).
const lift = 1.25;

const shapeOf = (b: Box) => {
  const { preset, wallRow } = b.architecture!,
    name = (b.kind === "wood" ? "wood-" : "") + (preset!.part ?? `${wallRow ? "mid" : "low"}-${preset!.form}`);
  // The same hole with a tenth of the triangles goes in beside it, for when it is far off.
  return shapes?.filter((p) => p.group === name || p.group === `far-${name}`);
};

// Where the wall doesn't end half a bay from the hole's middle, its outer ends move and its faces with them.
const half = presetPlan.bay / 2,
  reach = (x: number, [near, far]: [number, number]) =>
    x < 0.001 - half ? -near : x > half - 0.001 ? far : Math.max(0.01 - near, Math.min(far - 0.01, x));

/** Draws the whole of a broken panel with the first of its pieces. False if the shapes haven't come. */
export function drawPreset(b: Box, paint: PanelPaint, sheet: (surface: ArchitectureSurface) => ArchitectureMesh) {
  const a = b.architecture!,
    { flip, u, lead, ends } = a.preset!,
    parts = shapeOf(b);
  if (!parts?.length) return false;
  if (!lead) return true;
  const alongX = !!a.preset!.alongX,
    along = flip ? -1 : 1,
    // The street is at -z in the file.
    through = -(a.exterior ?? -1),
    deep = (alongX ? b.d : b.w) / (b.kind === "wood" ? presetPlan.timber : presetPlan.thick),
    // The two upper panels differ by 10 cm in height and share a shape.
    tall = a.wallRow ? b.h / 1.25 : 1,
    turned = along * through * (alongX ? 1 : -1) < 0,
    middle = (b.baseY ?? 0) + b.h / 2,
    foot = a.wallRow || a.level ? -Infinity : middle - b.h / 2,
    timber = b.kind === "wood",
    // A barn's own boards, or the pale ones that stood under a room's plaster.
    boards = rgb(paint.face.surface === "wood" ? paint.face.tint : "#a08a68"),
    brick: RGB = rgb(paint.face.surface === "brick" ? paint.face.tint : "#b3998a").map(
      (v, i) => v * 0.7 + [0.74, 0.68, 0.6][i] * 0.3,
    ) as RGB,
    core = timber ? boards : brick;
  for (const part of parts) {
    const far = part.group.startsWith("far-"),
      broken = part.material === "core",
      { surface, tint } = broken
        ? { surface: timber ? ("wood" as const) : ("brick" as const), tint: "" }
        : paint[part.material as "face" | "inside"],
      [red, green, blue] = broken ? core : rgb(tint),
      mesh = sheet(surface),
      start = mesh.positions.length / 3,
      { positions, normals, uvs, colors, indices } = part;
    for (let i = 0, k = 0; i < positions.length; i += 3, k++) {
      const s = (ends ? reach(positions[i], ends) : positions[i]) * along + u,
        y = positions[i + 1] * tall - b.h / 2,
        t = positions[i + 2] * through * deep,
        ns = normals[i] * along,
        nt = normals[i + 2] * through,
        x = alongX ? s : t,
        z = alongX ? t : s;
      mesh.positions.push(x, y, z);
      mesh.normals.push(alongX ? ns : nt, normals[i + 1], alongX ? nt : ns);
      const light = colors[k * 4] * lift * (broken || surface === "wood" ? 1 : wallWeather(alongX ? b.x + x : b.z + z, middle + y, foot));
      mesh.colors.push(Math.min(1, red * light), Math.min(1, green * light), Math.min(1, blue * light), broken ? fineFace : 1);
      // The faces run on from the panels beside them. Each broken brick has one of the tile's to itself, and boards their grain.
      if (broken || surface === "wood") mesh.uvs.push(uvs[k * 2], uvs[k * 2 + 1]);
      else mesh.uvs.push((((alongX ? b.x + x : b.z + z) + t) / tile) % 64, ((middle + y) / tile) % 64);
    }
    const triangles = far ? (mesh.far ??= []) : mesh.indices;
    for (let i = 0; i < indices.length; i += 3)
      triangles.push(start + indices[i], start + indices[i + (turned ? 2 : 1)], start + indices[i + (turned ? 1 : 2)]);
  }
  return true;
}
