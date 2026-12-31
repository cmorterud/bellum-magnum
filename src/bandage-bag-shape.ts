// The medic's bandage bag as it is drawn (src/render/aid-posts.ts, in one mesh
// with the aid posts): a canvas satchel with a red cross on a white patch, and
// rolls of bandage beside it. Metres; the origin is the ground under it.
import { box, mergeMeshes, place, type MeshData } from "./field-gun-geometry";

const canvas = [0.47, 0.42, 0.28],
  strap = [0.3, 0.2, 0.11],
  sheet = [0.86, 0.83, 0.75],
  red = [0.62, 0.12, 0.1];

export function bandageBagShape(): MeshData & { colors: number[] } {
  const parts: [MeshData, number[]][] = [
    [place(box(0.62, 0.36, 0.3), [0, 0.18, 0]), canvas],
    [place(box(0.66, 0.06, 0.36), [0, 0.38, 0]), canvas],
    [place(box(0.06, 0.4, 0.33), [-0.2, 0.2, 0]), strap],
    [place(box(0.06, 0.4, 0.33), [0.2, 0.2, 0]), strap],
  ];
  // The cross on both faces and on the lid, to be known from any side.
  for (const z of [0.17, -0.17])
    parts.push(
      [place(box(0.28, 0.26, 0.02), [0, 0.19, z]), sheet],
      [place(box(0.2, 0.06, 0.03), [0, 0.19, z]), red],
      [place(box(0.06, 0.2, 0.031), [0, 0.19, z]), red],
    );
  parts.push(
    [place(box(0.3, 0.02, 0.3), [0, 0.415, 0]), sheet],
    [place(box(0.22, 0.025, 0.07), [0, 0.42, 0]), red],
    [place(box(0.07, 0.026, 0.22), [0, 0.42, 0]), red],
    [place(box(0.11, 0.11, 0.2), [0.46, 0.055, 0.08], { y: 0.5 }), sheet],
    [place(box(0.11, 0.11, 0.2), [0.5, 0.055, -0.16], { y: -0.3 }), sheet],
  );
  const colors: number[] = [];
  for (const [mesh, tint] of parts) for (let i = 0; i < mesh.positions.length; i += 3) colors.push(...tint, 1);
  return { ...mergeMeshes(parts.map(([mesh]) => mesh)), colors };
}
