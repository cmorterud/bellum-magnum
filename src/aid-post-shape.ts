// The aid post as it is drawn (src/render/aid-posts.ts), one mesh for all of
// them: two dressing crates under a white sheet, a stretcher leant on them and
// the red cross on its flag, high enough to see over a parapet.
// Metres; the origin is the ground between the crates.
import { box, mergeMeshes, place, type MeshData } from "./field-gun-geometry";

const wood = [0.42, 0.34, 0.22],
  sheet = [0.83, 0.8, 0.71],
  red = [0.62, 0.12, 0.1],
  canvas = [0.47, 0.44, 0.33];

export function aidPostShape(): MeshData & { colors: number[] } {
  const parts: [MeshData, number[]][] = [
    [place(box(0.95, 0.5, 0.6), [0, 0.25, 0]), wood],
    [place(box(0.6, 0.38, 0.5), [0.1, 0.7, 0.02], { y: 0.12 }), wood],
    [place(box(0.66, 0.02, 0.56), [0.1, 0.9, 0.02], { y: 0.12 }), sheet],
    [place(box(0.34, 0.025, 0.1), [0.1, 0.905, 0.02], { y: 0.12 }), red],
    [place(box(0.1, 0.026, 0.34), [0.1, 0.905, 0.02], { y: 0.12 }), red],
    // The stretcher, on end against the crates: two poles and its canvas.
    [place(box(0.045, 2.1, 0.045), [-0.72, 1.0, 0.22], { z: -0.16 }), wood],
    [place(box(0.045, 2.1, 0.045), [-0.72, 1.0, -0.3], { z: -0.16 }), wood],
    [place(box(0.02, 1.7, 0.5), [-0.72, 1.0, -0.04], { z: -0.16 }), canvas],
    [place(box(0.05, 2.7, 0.05), [0.62, 1.35, -0.2]), wood],
    [place(box(0.78, 0.54, 0.02), [1.02, 2.4, -0.2]), sheet],
    [place(box(0.4, 0.12, 0.03), [1.02, 2.4, -0.2]), red],
    [place(box(0.12, 0.4, 0.031), [1.02, 2.4, -0.2]), red],
  ];
  const colors: number[] = [];
  for (const [mesh, tint] of parts) for (let i = 0; i < mesh.positions.length; i += 3) colors.push(...tint, 1);
  return { ...mergeMeshes(parts.map(([mesh]) => mesh)), colors };
}
