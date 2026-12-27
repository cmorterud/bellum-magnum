// Broken stone in the round, added a lump at a time to a painted mesh: the
// rubble of Fort Vaux, the rocks of the Vosges, a railway's ballast.
import { boulderMesh } from "./undergrowth";

export type Painted = { positions: number[]; normals: number[]; colors: number[]; indices: number[] };
const shapes = Array.from({ length: 5 }, (_, i) => i * 3 + 5);
const cuts = new Map<number, ReturnType<typeof boulderMesh>>();
/** Adds one broken lump, `w` by `h` by `d`, sitting in the ground at a point. */
export function addStone(
  out: Painted,
  at: { x: number; y: number; z: number },
  [w, h, d]: [number, number, number],
  yaw: number,
  colour: number[],
  seed: number,
  lone = true,
) {
  const key = shapes[Math.abs(Math.floor(seed)) % shapes.length];
  let rock = cuts.get(key);
  if (!rock) cuts.set(key, (rock = boulderMesh(key)));
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    first = out.positions.length / 3,
    // The mesh holds a stone 0.3 m across and then a smaller one beside it.
    end = lone ? rock.accents.indexOf(1) : rock.shades.length;
  for (let i = 0; i < end; i++) {
    const [x, y, z] = rock.positions.slice(i * 3, i * 3 + 3),
      [nx, ny, nz] = rock.normals.slice(i * 3, i * 3 + 3),
      px = (x / 0.3) * w,
      pz = (z / 0.3) * d,
      qx = nx / w,
      qy = ny / (2 * h),
      qz = nz / d,
      l = Math.hypot(qx, qy, qz) || 1,
      tone = rock.shades[i] * 1.45;
    out.positions.push(at.x + px * c + pz * s, at.y + (y / 0.15) * h, at.z - px * s + pz * c);
    out.normals.push((qx * c + qz * s) / l, qy / l, (-qx * s + qz * c) / l);
    out.colors.push(...colour.map((v) => v * tone), 1);
  }
  for (const i of rock.indices) if (i < end) out.indices.push(first + i);
}
