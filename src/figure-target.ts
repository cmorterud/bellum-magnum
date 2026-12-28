// Pop-up figures on Basic training's ranges (src/basic-training.ts): a man in
// plywood, painted and hinged at the ground, that swings up to be shot at and
// falls back when he is hit. The simulation keeps a stand-in soldier where he
// stands, whose hit spheres take the round; the renderer draws the figure
// instead (its art is src/figure-art.ts).

export const figureRules = {
  // Ticks to swing up, with a small overshoot, and to fall flat.
  rise: 7,
  fall: 6,
  thickness: 0.035,
};
/** How far a figure leans back, in radians, this many ticks after it began to swing up or fall. */
export function figureLean(up: boolean, age: number) {
  const flat = Math.PI / 2 - 0.06;
  if (up) {
    const t = Math.max(0, Math.min(1, age / figureRules.rise));
    // Up quickly, a little past the upright, and still.
    const settle = age > figureRules.rise ? Math.exp(-(age - figureRules.rise) / 4) * Math.sin((age - figureRules.rise) * 0.9) * 0.07 : 0;
    return flat * (1 - t) * (1 - t) - settle;
  }
  const t = Math.max(0, Math.min(1, age / figureRules.fall));
  return flat * t * t;
}
