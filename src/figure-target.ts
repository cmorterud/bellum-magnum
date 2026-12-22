// Pop-up figures on Basic training's ranges (src/basic-training.ts): a man in
// plywood, painted and hinged at the ground, that swings up to be shot at and
// falls back when he is hit. The simulation keeps a stand-in soldier where he
// stands, whose hit spheres take the round; the renderer draws this instead.

export type FigurePart = {
  name: string;
  shape: "box" | "cylinder";
  at: [number, number, number];
  size: [number, number, number];
  tint: string;
  // Turned face-on: a disc rather than a drum.
  disc?: boolean;
  // Stays on the ground while the figure swings.
  fixed?: boolean;
};

export const figureRules = {
  // Ticks to swing up, with a small overshoot, and to fall flat.
  rise: 7,
  fall: 6,
  thickness: 0.035,
};
const ply = "#8c8a6c",
  tunic = "#6f7567",
  face = "#c0a37c",
  helmet = "#4d5549",
  timber = "#5e4830",
  white = "#e4ddc4",
  red = "#a63d2c";

/** The figure in his own frame, standing: -z faces the man shooting at him. */
export function figureParts(): FigurePart[] {
  const t = figureRules.thickness,
    front = -t / 2 - 0.004;
  return [
    { name: "figure legs", shape: "box", at: [0, 0.42, 0], size: [0.36, 0.84, t], tint: ply },
    { name: "figure body", shape: "box", at: [0, 1.1, 0], size: [0.5, 0.62, t], tint: tunic },
    { name: "figure shoulders", shape: "box", at: [0, 1.38, 0], size: [0.4, 0.14, t], tint: tunic },
    { name: "figure head", shape: "cylinder", at: [0, 1.59, 0], size: [0.24, t, 0.27], tint: face, disc: true },
    { name: "figure helmet", shape: "cylinder", at: [0, 1.69, front], size: [0.31, 0.012, 0.2], tint: helmet, disc: true },
    { name: "figure belt", shape: "box", at: [0, 0.86, front], size: [0.5, 0.06, 0.01], tint: timber },
    { name: "aiming mark", shape: "cylinder", at: [0, 1.17, front], size: [0.26, 0.01, 0.26], tint: white, disc: true },
    { name: "aiming spot", shape: "cylinder", at: [0, 1.17, front - 0.006], size: [0.12, 0.01, 0.12], tint: red, disc: true },
    { name: "figure batten", shape: "box", at: [0, 0.75, t], size: [0.07, 1.4, 0.05], tint: timber },
    { name: "figure trough", shape: "box", at: [0, 0.05, 0.05], size: [0.9, 0.1, 0.3], tint: timber, fixed: true },
  ];
}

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
