// How a sleeve or a trouser leg creases, over (u, v): u once round it with the
// inside of the bend at 0.75, v from its lower end to its upper. Cloth folds
// round and creases sharp: rings bunched at both ends, deepest inside the
// bend, and long drags winding round between them. Drawn into the "folds" tile
// of the soldiers' atlas (src/model-surfaces.ts), so it costs no triangles.
const turn = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (x: number, w: number) => Math.exp(-((x / w) * (x / w)));

// A roll of cloth: round on top, turning over quickly into the crease below it.
const roll = (x: number) => {
  const t = x - Math.floor(x),
    k = t < 0.72 ? t / 0.72 : (1 - t) / 0.28;
  return k * k * (3 - 2 * k);
};

export type Fold = {
  /** 0 in the crease to 1 on the roll of cloth between two. */
  height: number;
  /** How deep the folds go here, 0 to 1. */
  depth: number;
};
export function limbFold(u: number, v: number, noise: (u: number, v: number, cells: number, seed: number) => number, out: Fold): Fold {
  const round = Math.abs(((u - 0.75 + 1.5) % 1) - 0.5),
    ends = Math.min(1, bell(v, 0.24) + bell(1 - v, 0.24)),
    inside = 0.22 + 0.78 * bell(round, 0.22),
    loose = noise(u, v, 4, 101),
    tight = noise(u, v, 3, 103),
    // Rings that wander, run together and part again.
    wander = 0.12 * Math.sin(turn * u + 0.7) + 0.05 * Math.sin(turn * 2 * u + 2.1) + 0.16 * (loose - 0.5),
    ring = roll(5.5 * (v + wander) + 0.5 * tight),
    bunched = ends * inside * smooth(0.2, 0.6, loose),
    // One long pull winds down the limb where the rings give out, so the two
    // never cross and net the cloth like cracked mud.
    drag = roll(v * 1.4 + 2 * u + 0.8 * loose),
    dragged = 0.6 * (1 - ends) * (1 - ends) * smooth(0.3, 0.7, tight),
    depth = bunched + dragged;
  out.height = depth > 0.001 ? (ring * bunched + drag * dragged) / depth : 1;
  out.depth = Math.min(1, depth);
  return out;
}
