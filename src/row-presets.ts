// How the walls of a row house (src/row-house.ts: Mons) break in ways made ahead
// (src/wall-presets.ts). Its walls are panels of any length, so a bay's hole goes
// where the wall was hit, or over the opening it spans, and the wall runs on from
// there to its own ends. What is left never breaks, as in a kit house.
import type { Box } from "./map";
import { piecesOf, presetPlan, type PresetForm, type PresetState } from "./preset-pieces";

const plan = presetPlan,
  // A bay's three panels, from the floor up.
  rows = [
    [0, 1],
    [1, 2.25],
    [2.25, 3.4],
  ] as const,
  // The least there is of a wall either side of a hole's middle.
  least = 1.15,
  // Shorter than this, a pier keeps a strip at one end; and shorter than a bay, one at each.
  bothEnds = 1.4,
  // A hit over this height leaves the wall below it to climb over.
  high = 1.7;

/** Any wall of a house in a row that players can enter. Shut houses (src/shell-house.ts) have their windows drawn across one. */
export const rowPanel = (b: Box) =>
  !!b.id?.startsWith("row-") &&
  (b.kind === "masonry" || b.kind === "wood") &&
  b.architecture?.part === "wall" &&
  b.architecture.gableSlope === undefined &&
  !b.architecture.fragment;

const isHead = (b: Box) => /-head(-\d+)?$/.test(b.id!);
/** In what order they stand on each other. */
export const rowOrder = (b: Box) => ({ level: b.architecture!.level, row: isHead(b) ? 2 : 0 });

/** The boxes left of a wall that was hit there, and the way in if a man on the ground can take it. */
export function rowPieces(b: Box, { flip, wide, hit }: PresetState, original: (id: string) => Box | undefined) {
  const alongX = b.w > b.d,
    length = alongX ? b.w : b.d,
    middle = alongX ? b.x : b.z,
    half = length / 2,
    out: Box[] = [],
    a = b.architecture!;
  // Places along the wall are from its middle.
  const at = (u: number, y0: number, y1: number, wallRow: number): Box => ({
    ...b,
    x: alongX ? b.x + u : b.x,
    z: alongX ? b.z : b.z + u,
    baseY: (b.baseY ?? 0) + y0,
    h: y1 - y0,
    architecture: { ...a, wallRow },
  });
  const lay = (boxes: Box[]) => {
    for (const box of boxes) out.push({ ...box, id: `${b.id}~${out.length}` });
  };
  const way = (u: number) => (a.level ? undefined : alongX ? { x: b.x + u, z: b.z, nx: 0, nz: 1 } : { x: b.x, z: b.z + u, nx: 1, nz: 0 });
  if (a.opening === "window" && !isHead(b)) {
    lay(piecesOf(b, { flip: false, form: "oo" }, "sill"));
    return { pieces: out, way: way(0) };
  }
  if (!isHead(b) && length < 2 * least) {
    // At the house's corner, or else away from where it was hit.
    const strip = (end: boolean) =>
      lay(piecesOf(at((end ? 1 : -1) * (half - plan.pier.length / 2), 0, b.h, 0), { flip: end, form: "oo" }, "pier"));
    if (length >= bothEnds) [false, true].forEach(strip);
    else strip(a.corner ? a.corner > 0 : flip);
    return { pieces: out, way: undefined };
  }
  // The hole's middle: over the opening, or where it was hit.
  let u = hit![0];
  if (isHead(b)) {
    const [p, q] = (b.supports ?? []).map(original).filter((s): s is Box => !!s);
    if (p && q) {
      const [low, up] = [p, q].map((s) => (alongX ? { at: s.x, half: s.w / 2 } : { at: s.z, half: s.d / 2 })).sort((m, n) => m.at - n.at);
      u = (low.at + low.half + up.at - up.half) / 2 - middle;
    }
  }
  u = Math.max(-half + least, Math.min(half - least, u));
  const ends: [number, number] = flip ? [half - u, half + u] : [half + u, half - u],
    bay = (y0: number, y1: number, wallRow: number, form: PresetForm) =>
      lay(piecesOf(at(u, y0, y1, wallRow), { flip, form }, undefined, ends));
  if (isHead(b)) {
    bay(0, b.h, a.wallRow || 2, "oc");
    return { pieces: out, way: undefined };
  }
  const tall = b.h > rows[2][0] + 0.5,
    top = tall ? rows[2][0] : b.h;
  if (wide && tall) {
    bay(...rows[0], 0, "ww");
    bay(...rows[1], 1, "ww");
    bay(top, b.h, 1, "oc");
  } else {
    // The wall over the hole, and under one that a man has to climb: no shape of these is modelled, so they are drawn plain.
    const plain = (y0: number, y1: number, wallRow: number) => {
      const box = at(0, y0, y1, wallRow);
      lay([
        {
          ...box,
          architecture: {
            ...box.architecture!,
            opening: undefined,
            corner: undefined,
            bearing: undefined,
            fragment: true,
            preset: { form: "cc", part: "plain", flip, u: 0, ...(alongX ? { alongX } : {}), lead: true },
          },
        },
      ]);
    };
    if (hit![1] > high) plain(...rows[0], 0);
    else bay(...rows[0], 0, "oo");
    bay(rows[1][0], top, 1, hit![1] > high ? "cc" : "oc");
    if (tall) plain(top, b.h, 1);
  }
  return { pieces: out, way: way(u) };
}
