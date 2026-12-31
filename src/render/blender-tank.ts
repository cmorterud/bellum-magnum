// Tanks made in Blender (art/, src/render/vehicle-models.ts). The model
// brings the hull, its guns and one shoe of its track; the shoe is run round
// the track's outline here, a mesh for each step of its run, as the tanks made
// in code have it (src/tank-geometry.ts), so only one shoe is downloaded.
import type * as pc from "playcanvas";
import type { GlbPart } from "../glb-read";
import { alongLoop, trackPhases, type TankMeshData } from "../tank-geometry";
import tracks from "../tank-tracks.json";
import type { TankModel } from "../tanks";

type Corner = readonly [z: number, y: number, reach: number];
/** Corners to a smooth closed path of (z, y): `rounded` in art/vehicle.py draws the frame to the same one. */
export function trackPath(corners: readonly Corner[], steps = 7): [number, number][] {
  return corners.flatMap(([z, y, reach], i) => {
    const [a, b] = [corners.at(i - 1)!, corners[(i + 1) % corners.length]].map((o) => {
      const far = Math.hypot(o[0] - z, o[1] - y),
        k = Math.min(reach, far / 2.05) / far;
      return [z + (o[0] - z) * k, y + (o[1] - y) * k];
    });
    return Array.from({ length: steps }, (_, s): [number, number] => {
      const t = s / (steps - 1),
        u = 1 - t;
      return [u * u * a[0] + 2 * u * t * z + t * t * b[0], u * u * a[1] + 2 * u * t * y + t * t * b[1]];
    });
  });
}

/** One side's track, `phase` of `trackPhases` steps through a shoe's length. */
export function runTrack(model: TankModel, side: -1 | 1, phase: number, shoe: GlbPart): TankMeshData {
  const gear = (tracks as unknown as Record<string, { corners: Corner[]; x: number; pitch: number; hidden?: number }>)[model],
    { points } = alongLoop(trackPath(gear.corners), gear.pitch, (phase / trackPhases) * gear.pitch),
    // What runs back inside the hull is not made.
    seen = points.filter((p) => p.y <= (gear.hidden ?? 9)),
    out: TankMeshData = { positions: [], normals: [], uvs: [], colors: [], indices: [] },
    count = shoe.positions.length / 3;
  for (const [k, p] of seen.entries()) {
    // Over the top the path runs aft, along the shoe's own Z; elsewhere the shoe is turned to it.
    const s = p.dy,
      c = p.dz;
    // Shoes wear and rust a little apart.
    const tone = 0.88 + (((k * 7) % 5) / 5) * 0.2;
    for (let i = 0; i < count; i++) {
      const [x, y, z] = shoe.positions.subarray(i * 3, i * 3 + 3),
        [nx, ny, nz] = shoe.normals.subarray(i * 3, i * 3 + 3);
      out.positions.push(side * gear.x + x, p.y + y * c + z * s, p.z - y * s + z * c);
      out.normals.push(nx, ny * c + nz * s, -ny * s + nz * c);
      for (let q = 0; q < 3; q++) out.colors.push(shoe.colors[i * 4 + q] * tone);
      out.colors.push(1);
    }
    for (const v of shoe.uvs) out.uvs.push(v);
    for (const i of shoe.indices) out.indices.push(k * count + i);
  }
  return out;
}

const undusted = new WeakMap<pc.Material, pc.Material>();
/** The vehicles' paint without the pale dust that settles on what faces up: it lay on the floor inside a burst hull too. */
export function undustedMaterial(plates: pc.Material) {
  let made = undusted.get(plates);
  if (!made) {
    undusted.set(plates, (made = plates.clone()));
    made.setParameter("wearAmount", [0.5, 0]);
    made.update();
  }
  return made;
}
