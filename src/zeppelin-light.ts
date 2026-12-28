import { hullRadius, zeppelinHull, zeppelinLevels } from "./zeppelin-map";

// Light inside the Zeppelin's hull (2026-12-13, Cody: "kind of dark on the
// inside, and the walls / floors flicker when the player moves their view").
//
// The dusk sun stands 9 degrees up, so inside the envelope it only ever
// reached through gaps between boxes: grazing streaks across the floors and
// walls that the shadow map resolved differently whenever the view turned
// (the cascades refit to the camera). Under doped linen no sun reaches in at
// all, so everything under the skin leaves the sun out entirely and is lit by
// the sky fill and the ship's own electric lamps instead.

// Light mask bits (PlayCanvas MASK_AFFECT_DYNAMIC / MASK_AFFECT_LIGHTMAPPED).
// The sun lights mask 1 only. Surfaces under the skin carry mask 2, so the sun
// skips them while clustered lamps with mask 2 still light them. The project
// bakes no lightmaps, so mask 2 means nothing else.
export const underSkinMask = 2;
// Lamps, muzzle flashes and bursts light both the open air and under the skin.
export const everywhereMask = 1 | 2;

// Whether a piece spanning these world bounds stands under the skin: below
// the top walk and with its middle inside the envelope (a little slack, so
// walls hugging the skin count).
export function underZeppelinSkin(min: { x: number; y: number; z: number }, max: { x: number; y: number; z: number }) {
  if (max.y > zeppelinLevels.top - 0.02) return false;
  const x = (min.x + max.x) / 2,
    y = (min.y + max.y) / 2,
    z = (min.z + max.z) / 2;
  const r = hullRadius(x);
  return r > 0 && Math.hypot(y - zeppelinHull.axis, z) < r + 0.3;
}

// A warm electric lamp's pool: intensity and reach in metres.
export interface HullLamp {
  x: number;
  y: number;
  z: number;
  intensity: number;
  range: number;
}
export const hullLampLight = { color: "#ffd2a0", intensity: 1.5, range: 8.5 };

// Every lamp fitting the ship hangs (rendering.ts buildZeppelin) carries a
// hullLampLight. The spaces between them (bomb bay, the engine stations, the
// spawn room, the stair towers) get an unseen fill of the same tint, so no
// stretch of keel falls back to sky light alone. Stern half; the bow is the
// same turned 180 degrees.
export function hullFills(): HullLamp[] {
  const { keel, gallery } = zeppelinLevels;
  const half: HullLamp[] = [
    { x: -5, y: keel + 2.6, z: 0, intensity: 1.3, range: 9 },
    { x: -30, y: keel + 2.6, z: 0, intensity: 1.3, range: 9 },
    { x: -54, y: keel + 2.4, z: -1.6, intensity: 1.2, range: 7 },
    { x: -55, y: keel + 2.4, z: 1.9, intensity: 1.1, range: 6 },
    { x: -55, y: gallery + 2.6, z: 1.9, intensity: 1.1, range: 6 },
    { x: -55, y: gallery + 5.2, z: 1.9, intensity: 1.1, range: 6 },
    { x: -6, y: gallery + 2.6, z: -3.4, intensity: 1.1, range: 6 },
    { x: -19, y: gallery + 2.6, z: -3.4, intensity: 1.1, range: 6 },
  ];
  return [...half, ...half.map((l) => ({ ...l, x: -l.x, z: -l.z }))];
}

// Coplanar faces. The hull's fill boxes end exactly where the floors laid on
// them end, the top walk's planking overlaps itself, and the stair towers'
// walls share their corners: two surfaces in one plane, which the depth test
// settles differently pixel by pixel as the view moves, so floors and walls
// shimmered between two looks (Cody 2026-12-13). Drawn only, colliders
// unchanged: of each such pair one face is pulled back a centimetre, the
// fill under a floor, otherwise the smaller face.
export const faceInset = 0.01;
// Metres each face of a box is drawn inside its collider: +x, -x, +y, -y, +z, -z.
export type FaceInsets = [number, number, number, number, number, number];
interface Extent {
  id: string;
  lo: [number, number, number];
  hi: [number, number, number];
  walkable: boolean;
}
export function coplanarInsets(
  boxes: readonly { id?: string; x: number; z: number; w: number; d: number; h: number; baseY?: number; walkable?: boolean }[],
) {
  const extents: Extent[] = boxes.map((b) => {
    const y0 = b.baseY ?? 0;
    return { id: b.id ?? "", lo: [b.x - b.w / 2, y0, b.z - b.d / 2], hi: [b.x + b.w / 2, y0 + b.h, b.z + b.d / 2], walkable: !!b.walkable };
  });
  const insets = new Map<string, FaceInsets>();
  const overlap = (a: Extent, b: Extent, axis: number) => Math.min(a.hi[axis], b.hi[axis]) - Math.max(a.lo[axis], b.lo[axis]);
  const inset = (e: Extent, face: number) => insets.get(e.id)?.[face] ?? 0;
  const plane = (e: Extent, axis: number, high: boolean) => (high ? e.hi[axis] - inset(e, axis * 2) : e.lo[axis] + inset(e, axis * 2 + 1));
  // Pulling one face back can land it on a third; go again until none share.
  for (let pass = 0; pass < 8; pass++) {
    let pulled = false;
    for (let i = 0; i < extents.length; i++)
      for (let j = i + 1; j < extents.length; j++) {
        const a = extents[i],
          b = extents[j];
        // Two that lie apart share no face, and most do.
        if (a.lo[0] > b.hi[0] || b.lo[0] > a.hi[0] || a.lo[1] > b.hi[1] || b.lo[1] > a.hi[1] || a.lo[2] > b.hi[2] || b.lo[2] > a.hi[2])
          continue;
        for (let axis = 0; axis < 3; axis++) {
          const u = axis === 0 ? 1 : 0,
            v = axis === 2 ? 1 : 2;
          if (overlap(a, b, u) <= 1e-3 || overlap(a, b, v) <= 1e-3) continue;
          const area = (e: Extent) => (e.hi[u] - e.lo[u]) * (e.hi[v] - e.lo[v]);
          for (const high of [true, false]) {
            if (Math.abs(plane(a, axis, high) - plane(b, axis, high)) > 1e-4) continue;
            // A floor wins its own top over the fill it lies on.
            const loser = axis === 1 && high && a.walkable !== b.walkable ? (a.walkable ? b : a) : area(a) < area(b) ? a : b;
            const face = axis * 2 + (high ? 0 : 1),
              row = insets.get(loser.id) ?? [0, 0, 0, 0, 0, 0];
            row[face] += faceInset;
            insets.set(loser.id, row);
            pulled = true;
          }
        }
      }
    if (!pulled) break;
  }
  return insets;
}
