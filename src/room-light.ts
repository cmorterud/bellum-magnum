import type { Box, MapDefinition } from "./map";
import type { DestructionState } from "./destruction";
import type { ArchitectureMesh } from "./architecture-geometry";
import { kitStory } from "./house-kit";

type Building = NonNullable<MapDefinition["buildings"]>[number];
type Vec3 = [number, number, number];
export type Opening = { at: Vec3; weight?: number };

// Baked daylight for kit-building interiors: rooms darken away from their
// windows and doors. The value multiplies vertex colour once, at build time,
// so it costs nothing per frame and works at every quality level.
export const roomLightRules = { indoor: 0.4, reach: 1.8, strength: 0.6 };

const openingCache = new WeakMap<Building, Opening[]>();
function openings(b: Building): Opening[] {
  let list = openingCache.get(b);
  if (!list) {
    const kit = b.kit!;
    list = [
      // Window posts stand 1 m inside; the light comes through the opening.
      ...kit.windows.map((w) => ({ at: [w.x + Math.sin(w.yaw), (w.y ?? b.baseY) + 1.6, w.z - Math.cos(w.yaw)] as Vec3 })),
      ...kit.entrances.map((e) => ({ at: [e.x, b.baseY + 1.1, e.z] as Vec3 })),
    ];
    openingCache.set(b, list);
  }
  return list;
}

export function insideBuilding(b: Building, p: Vec3) {
  return (
    Math.abs(p[0] - b.x) < b.w / 2 - 0.02 &&
    Math.abs(p[2] - b.z) < b.d / 2 - 0.02 &&
    p[1] > b.baseY - 0.2 &&
    p[1] < b.baseY + b.stories * kitStory + 0.05
  );
}

// Breaches (polish D8): an outer wall holed or blown out, or the roof or top
// ceiling gone, lets daylight in like another window. Holed (stage 1) lets
// in under half of what a gap does; a blown-out bay lets in more than a window.
export const breachRules = { holed: 0.6, open: 1.6 };
const daylightParts = (b: Box, top: number) => {
  const a = b.architecture;
  return !!a && ((a.part === "wall" && a.exterior !== undefined) || a.part === "roof" || (a.part === "ceiling" && a.level >= top - 1));
};
// The pieces of a building that can let daylight in, cached per destruction state.
const piecesCache = new WeakMap<DestructionState, Map<string, string[]>>();
export function daylightPieces(state: DestructionState, b: Building) {
  let byBuilding = piecesCache.get(state);
  if (!byBuilding) piecesCache.set(state, (byBuilding = new Map()));
  let ids = byBuilding.get(b.id);
  if (!ids) {
    ids = Object.values(state.objects)
      .filter((o) => o.original.architecture?.building === b.id && daylightParts(o.original, b.stories))
      .map((o) => o.id);
    byBuilding.set(b.id, ids);
  }
  return ids;
}
export function breaches(state: DestructionState | undefined, b: Building): Opening[] {
  if (!state || !b.kit) return [];
  const out: Opening[] = [];
  for (const id of daylightPieces(state, b)) {
    const o = state.objects[id];
    if (!o || o.stage === 0) continue;
    const box = o.original,
      base = box.baseY ?? 0,
      part = box.architecture!.part;
    // Through a wall at chest height; through a roof from its underside.
    out.push({
      at: [box.x, part === "wall" ? base + Math.min(box.h, 1.6) : base, box.z],
      weight: o.stage === 2 ? breachRules.open : breachRules.holed,
    });
  }
  return out;
}
// Changes whenever a breach opens or widens: rebake the building's light when it does.
export function breachKey(state: DestructionState | undefined, b: Building) {
  if (!state || !b.kit) return 0;
  let key = 0;
  for (const id of daylightPieces(state, b)) key = (key * 3 + (state.objects[id]?.stage ?? 0)) % 1000000007;
  return key;
}

// 1 outdoors; indoors between roomLightRules.indoor and 1.
export function roomLight(b: Building, p: Vec3, n: Vec3, extra: readonly Opening[] = []) {
  if (!b.kit || !insideBuilding(b, p)) return 1;
  let sum = 0;
  for (const list of [openings(b), extra])
    for (const o of list) {
      const dx = o.at[0] - p[0],
        dy = o.at[1] - p[1],
        dz = o.at[2] - p[2];
      // Light from another storey doesn't reach this one.
      if (dy < -1.2 || dy > 2.4) continue;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1,
        facing = (dx * n[0] + dy * n[1] + dz * n[2]) / d;
      sum += ((o.weight ?? 1) * Math.min(1, Math.max(0, facing * 0.6 + 0.4))) / (1 + (d / roomLightRules.reach) ** 2);
    }
  return Math.min(1, roomLightRules.indoor + roomLightRules.strength * Math.min(1, sum));
}

// Darkens the vertex colours of one architecture box's meshes in place.
// The meshes are local to the box centre (base + h / 2).
export function shadeArchitecture(
  meshes: ArchitectureMesh[],
  box: { x: number; z: number; baseY?: number },
  h: number,
  b: Building,
  extra: readonly Opening[] = [],
) {
  if (!b.kit) return meshes;
  const cy = (box.baseY ?? 0) + h / 2,
    { indoor, reach, strength } = roomLightRules,
    // The bounds of insideBuilding.
    halfW = b.w / 2 - 0.02,
    halfD = b.d / 2 - 0.02,
    low = b.baseY - 0.2,
    high = b.baseY + b.stories * kitStory + 0.05,
    lights = [...openings(b), ...extra];
  // roomLight at every corner, 5 cm off its face, without making a vector of each.
  for (const { positions, normals, colors } of meshes)
    for (let i = 0; i < positions.length; i += 3) {
      const nx = normals[i],
        ny = normals[i + 1],
        nz = normals[i + 2],
        x = box.x + positions[i] + nx * 0.05,
        y = cy + positions[i + 1] + ny * 0.05,
        z = box.z + positions[i + 2] + nz * 0.05;
      if (!(Math.abs(x - b.x) < halfW && Math.abs(z - b.z) < halfD && y > low && y < high)) continue;
      let sum = 0;
      for (const { at, weight } of lights) {
        const dy = at[1] - y;
        if (dy < -1.2 || dy > 2.4) continue;
        const dx = at[0] - x,
          dz = at[2] - z,
          d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1,
          facing = (dx * nx + dy * ny + dz * nz) / d,
          far = d / reach;
        sum += ((weight ?? 1) * Math.min(1, Math.max(0, facing * 0.6 + 0.4))) / (1 + far * far);
      }
      const light = Math.min(1, indoor + strength * Math.min(1, sum)),
        c = (i / 3) * 4;
      colors[c] *= light;
      colors[c + 1] *= light;
      colors[c + 2] *= light;
    }
  return meshes;
}
