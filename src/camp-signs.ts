// The camp's notice boards and lane fences. Each is one of the map's solid
// boxes, so a shell can still knock it down (src/render/destruction.ts); this
// is what stands in for the bare box: a board of planks, lettered, on two posts.
import type { ArchitectureMesh } from "./architecture-geometry";
import { campPaint as paint, pick, Plot } from "./camp-carpentry";
import { Joinery } from "./joinery";
import type { Box } from "./map";

/** The model for a box the camp draws itself, about the foot of the box; undefined leaves it to the usual look. */
export function campStandIn(b: Box): ArchitectureMesh[] | undefined {
  const id = b.id ?? "";
  // The station boards' old middle posts are inside the new boards' frames.
  if (id.startsWith("training-post-")) return [];
  if (b.architecture?.building === "range-board" && b.architecture.sign) return signboard(b, b.architecture.sign);
  if (id.startsWith("training-lane-")) return fence(b);
  if (id.startsWith("training-hop-rail-")) return hurdle(b);
  if (id.startsWith("training-firing-line-")) return firingPoint(b);
}

function signboard(b: Box, text: string) {
  const j = new Joinery(),
    p = new Plot(j, 0, 0, 0),
    foot = -(b.baseY ?? 0),
    big = b.w > 4.5,
    back = big ? paint.ink : "#3c4a36",
    n = Math.round(b.x * 3 + b.z),
    rows = Math.max(2, Math.round(b.h / 0.24)),
    course = b.h / rows,
    side = b.w / 2 - 0.05;
  for (let r = 0; r < rows; r++) p.box("wood", 0, r * course + 0.004, 0, b.w - 0.12, course - 0.008, 0.05, back);
  for (const s of [-1, 1]) {
    p.box("wood", s * side, foot, 0, 0.12, b.h - foot + 0.14, 0.12, paint.post);
    p.box("wood", s * side, b.h + 0.14, 0, 0.17, 0.04, 0.17, paint.dark);
  }
  p.box("wood", 0, b.h, 0, b.w - 0.1, 0.06, 0.16, pick(paint.old, n));
  // Painted lines round the lettering, and the same again on the other side.
  const wide = b.w - 0.42,
    high = b.h - 0.16;
  for (const turn of [0, Math.PI]) {
    const face = new Plot(j, 0, 0, 0, turn);
    for (const y of [0.08, 0.08 + high]) face.box("plaster", 0, y - 0.0125, 0.027, wide, 0.025, 0.004, paint.cream);
    for (const s of [-1, 1]) face.box("plaster", (s * wide) / 2, 0.08, 0.027, 0.025, high, 0.004, paint.cream);
    face.letters(text, 0, b.h / 2, 0.031, b.h * 0.42, wide * 0.9, paint.cream);
  }
  return j.meshes();
}

/** Post and rail along a lane, in the box's own length. */
function fence(b: Box) {
  const j = new Joinery(),
    p = new Plot(j, 0, 0, 0),
    n = Math.round(b.x * 5 + b.z);
  for (const s of [-1, 0, 1]) p.box("wood", 0, 0, s * (b.d / 2 - 0.1), 0.12, b.h + 0.1, 0.12, paint.post);
  for (const [k, y] of [0.34, 0.76].entries())
    p.beam("wood", [0.08, y, -b.d / 2], [0.08, y + ((n + k) % 3) * 0.012, b.d / 2], 0.05, 0.12, pick(paint.plank, n + k));
  return j.meshes();
}
function hurdle(b: Box) {
  const j = new Joinery(),
    p = new Plot(j, 0, 0, 0);
  for (const s of [-1, 1]) p.box("wood", s * (b.w / 2 - 0.1), 0, 0, 0.1, b.h, 0.22, paint.post);
  p.beam("wood", [-b.w / 2, b.h - 0.04, 0], [b.w / 2, b.h - 0.04, 0], 0.1, 0.09, paint.white);
  p.beam("wood", [-b.w / 2 + 0.1, 0.13, 0], [b.w / 2 - 0.1, 0.13, 0], 0.05, 0.08, pick(paint.plank, b.z));
  return j.meshes();
}
/** Where a man lies to fire: a pegged board to his front and matting to lie on behind it. */
function firingPoint(b: Box) {
  const j = new Joinery(),
    p = new Plot(j, 0, 0, 0);
  p.box("wood", 0, 0, 0, b.w, b.h, b.d, pick(paint.plank, b.x));
  for (const s of [-1, 1]) p.box("wood", s * (b.w / 2 - 0.2), 0, -0.09, 0.07, b.h + 0.08, 0.07, paint.post);
  p.box("fabric", 0, 0.004, 1.15, 0.95, 0.022, 1.9, "#a08d62", 0.02);
  return j.meshes();
}
