// The torn edge of a floor or a ceiling whose next bay has gone: boards snapped
// at all lengths, joists split where they were left hanging, and laths trailing
// from the plaster. Nothing here collides, and it reaches a forearm at most.
import type { ArchitectureMesh, ArchitectureSurface } from "./architecture-geometry";
import type { Box, MapDefinition } from "./map";
import { scatterHash } from "./ground-scatter";
import { rgb, shaded, tile, WallFaces, type P3 } from "./wall-faces";

/** Which edges have nothing beyond them: west, east, north, south. */
export type OpenEdges = [boolean, boolean, boolean, boolean];

const decksOf = new WeakMap<Box[], Map<string, Box[]>>();
/** Read from the map as it was built, once per map. An edge a wall still carries is whole. */
export function openEdges(map: MapDefinition, b: Box): OpenEdges {
  let houses = decksOf.get(map.boxes);
  if (!houses) {
    houses = new Map();
    for (const q of map.boxes) {
      const a = q.architecture;
      if (!a?.ruin || !["floor", "ceiling", "wall", "detail", "stair"].includes(a.part)) continue;
      const list = houses.get(a.building);
      if (list) list.push(q);
      else houses.set(a.building, [q]);
    }
    decksOf.set(map.boxes, houses);
  }
  const own = houses.get(b.architecture!.building) ?? [],
    y = (b.baseY ?? 0) + b.h / 2,
    walls = own.filter((q) => q.architecture!.part === "wall"),
    // Boards end in the house's outer walls, whether or not those still stand.
    within = (at: number, axis: "x" | "z", size: "w" | "d") =>
      at > Math.min(...walls.map((q) => q[axis] - q[size] / 2)) + 0.4 && at < Math.max(...walls.map((q) => q[axis] + q[size] / 2)) - 0.4;
  return (
    [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const
  ).map(([dx, dz]) => {
    const x = b.x + dx * (b.w / 2 + 0.15),
      z = b.z + dz * (b.d / 2 + 0.15);
    if (!within(x, "x", "w") || !within(z, "z", "d")) return false;
    return !own.some(
      (q) =>
        q !== b &&
        Math.abs(q.x - x) < q.w / 2 + 0.05 &&
        Math.abs(q.z - z) < q.d / 2 + 0.05 &&
        (q.baseY ?? 0) - 0.3 < y &&
        (q.baseY ?? 0) + q.h + 0.3 > y,
    );
  }) as OpenEdges;
}

/** Draws the torn edges of a floor or ceiling centred on its own middle. */
export function tornEdges(b: Box, open: OpenEdges, sheet: (surface: ArchitectureSurface) => ArchitectureMesh, tint: string) {
  const ceiling = b.architecture!.part === "ceiling",
    seed = Math.round(b.x * 13 + b.z * 29);
  open.forEach((gone, edge) => {
    if (!gone) return;
    const side = edge % 2 ? 1 : -1,
      endOn = edge < 2,
      // Along the edge, up, and out from it.
      faces = new WallFaces(sheet("wood"), !endOn),
      half = (endOn ? b.w : b.d) / 2,
      length = endOn ? b.d : b.w,
      wide = endOn ? 0.17 : 0.11,
      count = Math.round(length / wide);
    const plank = (u0: number, u1: number, y0: number, y1: number, near: number, far: number, colour: string, shade: number) => {
      const c = shaded(rgb(colour), shade),
        at = (u: number, y: number, o: number): P3 => [u, y, side * (half + o)],
        uv = (p: P3): [number, number] => [p[2] / tile, (p[0] + p[1]) / tile];
      for (const [y, n, k] of [
        [y0, -1, 0.7],
        [y1, 1, 1.05],
      ])
        faces.face([at(u0, y, -0.05), at(u1, y, -0.05), at(u1, y, far), at(u0, y, near)], [0, n, 0], shaded(c, k), uv);
      for (const [u, n, o] of [
        [u0, -1, near],
        [u1, 1, far],
      ])
        faces.face([at(u, y0, -0.05), at(u, y0, o), at(u, y1, o), at(u, y1, -0.05)], [n, 0, 0], shaded(c, 0.85), uv);
      // Fresh wood in the break.
      faces.face([at(u0, y0, near), at(u1, y0, far), at(u1, y1, far), at(u0, y1, near)], [0, 0, side], shaded(rgb("#b89a6c"), shade), uv);
    };
    for (let i = 0; i < count; i++) {
      const r = scatterHash(seed, edge, i, 95);
      if (r < 0.16) continue;
      const u = -length / 2 + (i * length) / count,
        // Boards break in runs: a long tongue here, a bite there.
        run = scatterHash(seed, edge, Math.floor(i / 4), 96),
        reach = (endOn ? 0.05 + run * 0.26 : 0.02 + run * 0.1) + r * 0.13,
        split = (scatterHash(seed, edge, i, 97) - 0.5) * 0.18,
        top = b.h / 2 - 0.004,
        shade = 0.72 + scatterHash(seed, edge, i, 98) * 0.4;
      plank(
        u + 0.006,
        u + length / count - 0.006,
        top - 0.032,
        top,
        Math.max(0.01, reach - split),
        Math.max(0.01, reach + split),
        tint,
        shade,
      );
      // Laths under the plaster, thinner and further gone.
      if (ceiling || i % 2) plank(u + 0.03, u + 0.06, -b.h / 2, -b.h / 2 + 0.012, reach * 0.8, reach * 0.8 + 0.05, "#a48a62", shade);
    }
    if (!endOn)
      for (const x of [-b.w * 0.28, b.w * 0.28]) {
        const long = 0.12 + scatterHash(seed, edge, Math.round(x * 9), 99) * 0.26;
        plank(x - 0.06, x + 0.06, -b.h / 2 - 0.14, -b.h / 2, long, long + 0.09, "#6e543c", 1);
      }
  });
}
