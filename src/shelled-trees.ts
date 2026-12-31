// Trees after a barrage, from models made in Blender (art/trees.py), a trial
// behind `?blender`: broken trunks and the boughs left on them, in the measures
// and the colours of src/forest-geometry.ts, whose place they take.
import { barkShade, type ForestGeometry, type ForestShape, heartwood } from "./forest-geometry";
import { emptyProp, layPart, turned } from "./prop-build";
import type { PropPart } from "./prop-parts";

export const treesModel = "trees";
const pieces: { [shape in ForestShape]?: string } = { spar: "spar", snag: "snag", deadLimbs: "boughs" };

/** One of four variants of this shape; undefined for what has no model. */
export function shelledTree(models: ReadonlyMap<string, PropPart>, shape: ForestShape, variant: number): ForestGeometry | undefined {
  const piece = pieces[shape],
    look = variant % 4;
  if (!piece) return undefined;
  // Two trunks and two sets of boughs, put together four ways.
  const which = shape === "deadLimbs" ? look >> 1 : look % 2,
    how = { at: [0, 0, 0] as const, turn: turned(look * 2.4) },
    out = emptyProp();
  layPart(out, models.get(`${piece}_${which}`), { ...how, tint: [1, 1, 1] });
  const { positions: p, colors: c } = out;
  if (shape !== "deadLimbs")
    for (let i = 0; i < p.length / 3; i++) {
      const damp = barkShade(shape === "snag" ? p[i * 3 + 1] * 0.5 : p[i * 3 + 1], Math.atan2(p[i * 3 + 2], p[i * 3]), look + 17);
      for (let k = 0; k < 3; k++) c[i * 4 + k] *= damp[k];
    }
  layPart(out, models.get(`${piece}wood_${which}`), { ...how, tint: heartwood.map((v) => v * 0.8) });
  const { far, ...near } = out;
  return { ...near, shadow: far };
}
