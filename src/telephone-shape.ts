// A side's telephone as it is drawn (src/render/aid-posts.ts, in one mesh with
// the aid posts): a set in its wooden case on a post, with the line running
// off either way. Cut, the ends of the line lie on the ground.
// Metres; the origin is the ground at the foot of the post.
import { box, mergeMeshes, place, type MeshData } from "./field-gun-geometry";

const wood = [0.36, 0.28, 0.18],
  walnut = [0.3, 0.17, 0.08],
  black = [0.07, 0.07, 0.07],
  brass = [0.72, 0.55, 0.22],
  china = [0.85, 0.84, 0.78];

export function telephoneShape(cut = false): MeshData & { colors: number[] } {
  const parts: [MeshData, number[]][] = [
    [place(box(0.1, 2.7, 0.1), [0, 1.35, 0]), wood],
    [place(box(0.8, 0.07, 0.08), [0, 2.5, 0]), wood],
    [place(box(0.06, 0.12, 0.06), [-0.34, 2.6, 0]), china],
    [place(box(0.06, 0.12, 0.06), [0.34, 2.6, 0]), china],
    // The set: its case, the lid as a shelf, two bells and the handset on its rest.
    [place(box(0.36, 0.44, 0.2), [0, 1.18, 0.14]), walnut],
    [place(box(0.42, 0.04, 0.3), [0, 0.95, 0.2]), wood],
    [place(box(0.09, 0.09, 0.05), [-0.09, 1.32, 0.26]), brass],
    [place(box(0.09, 0.09, 0.05), [0.09, 1.32, 0.26]), brass],
    [place(box(0.3, 0.05, 0.06), [0, 1.45, 0.17]), black],
    [place(box(0.07, 0.1, 0.09), [-0.14, 1.43, 0.17]), black],
    [place(box(0.07, 0.1, 0.09), [0.14, 1.43, 0.17]), black],
  ];
  for (const side of [-1, 1])
    parts.push(
      cut
        ? [place(box(0.03, 2.45, 0.03), [side * 0.46, 1.36, 0], { z: side * 0.1 }), black]
        : // Down to a peg some way off.
          [place(box(4.6, 0.03, 0.03), [side * 2.45, 1.35, 0], { z: side * -0.56 }), black],
    );
  const colors: number[] = [];
  for (const [mesh, tint] of parts) for (let i = 0; i < mesh.positions.length; i += 3) colors.push(...tint, 1);
  return { ...mergeMeshes(parts.map(([mesh]) => mesh)), colors };
}
