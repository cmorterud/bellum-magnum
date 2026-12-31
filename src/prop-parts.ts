// The parts of a piece of scenery made in Blender (art/), by name. A part may
// bring a second, plainer set of faces between some of its own corners, in the
// material "far": what is drawn of it from far off (src/engine/render/far-shapes.ts).
import type { GlbPart } from "./glb-read";

export interface PropPart extends GlbPart {
  /** Its plainer triangles, or all of them where it brings none. */
  far: ArrayLike<number>;
}

export function propParts(parts: readonly GlbPart[]): ReadonlyMap<string, PropPart> {
  const plain = new Map(parts.filter((p) => p.material === "far").map((p) => [p.group, p]));
  return new Map(
    parts
      .filter((p) => p.material !== "far")
      .map((p) => {
        const other = plain.get(p.group);
        return [p.group, { ...p, far: other ? cornersIn(p, other) : p.indices }];
      }),
  );
}

/** The triangles of `other`, by the nearest corners of `part`: the file holds each set's corners apart. */
function cornersIn(part: GlbPart, other: GlbPart) {
  const a = part.positions,
    b = other.positions,
    same = Array.from({ length: b.length / 3 }, (_, k) => {
      let best = 0,
        least = Infinity;
      for (let i = 0; i < a.length; i += 3) {
        const d = (a[i] - b[k * 3]) ** 2 + (a[i + 1] - b[k * 3 + 1]) ** 2 + (a[i + 2] - b[k * 3 + 2]) ** 2;
        if (d < least) {
          least = d;
          best = i / 3;
        }
      }
      return best;
    });
  return Array.from(other.indices, (i) => same[i]);
}
