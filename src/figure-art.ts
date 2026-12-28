// The pop-up figures' paint: sawn out of plywood and painted by the camp's own
// hand. An enemy has a steel helmet, a rifle and an aiming mark; a stretcher
// bearer, whom nobody may shoot, has no helmet, his arms up and a white
// satchel. The two outlines tell them apart before the colours do.
import { figureRules } from "./figure-target";
import { Joinery } from "./joinery";

type Shape = readonly (readonly [number, number])[];
const t = figureRules.thickness;
/** Coats of paint lie one over another, each this much nearer the shooter. */
const coat = 0.004;
const mirrored = (s: Shape): Shape => s.map(([x, y]) => [-x, y]);
const round = (x: number, y: number, rx: number, ry = rx, n = 14): Shape =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * rx, y + Math.sin((i / n) * Math.PI * 2) * ry]);
const slab = (x0: number, y0: number, x1: number, y1: number): Shape => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
/** A band from one point to another, `w` wide. */
const strap = (x0: number, y0: number, x1: number, y1: number, w: number): Shape => {
  const l = Math.hypot(x1 - x0, y1 - y0),
    nx = ((y1 - y0) / l) * (w / 2),
    ny = (-(x1 - x0) / l) * (w / 2);
  return [
    [x0 + nx, y0 + ny],
    [x1 + nx, y1 + ny],
    [x1 - nx, y1 - ny],
    [x0 - nx, y0 - ny],
  ];
};
const head = "#d8b48d",
  dark = "#2c2d28";

export interface FigureArt {
  /** What swings up and falls, from the hinge at the ground. */
  board: Joinery;
  /** The trough he lies in, and his counterweight. */
  trough: Joinery;
}
export function figureArt(friend = false): FigureArt {
  const board = new Joinery(),
    trough = new Joinery();
  const saw = (s: Shape, tint: string) => board.sawn(s, 0, t, tint),
    paint = (s: Shape, tint: string, layer = 1) =>
      board.face(
        "plaster",
        s.map(([x, y]) => [x, y, -t / 2 - coat * layer]),
        tint,
        [s[0][0], s[0][1], 1],
      );
  const both = (put: (s: Shape, tint: string, layer?: number) => void, s: Shape, tint: string, layer?: number) => {
    put(s, tint, layer);
    put(mirrored(s), tint, layer);
  };
  const cloth = friend ? "#6b97b8" : "#7b8560",
    shade = friend ? "#527a9a" : "#5e6947",
    legs = friend ? "#a08f63" : "#6a7352";
  // Legs, puttees or boots.
  both(
    saw,
    [
      [0.02, 0.05],
      [0.17, 0.05],
      [0.2, 0.75],
      [0, 0.75],
    ],
    legs,
  );
  both(
    paint,
    friend
      ? slab(0.03, 0.1, 0.175, 0.4)
      : [
          [0.02, 0.05],
          [0.17, 0.05],
          [0.18, 0.36],
          [0.02, 0.36],
        ],
    friend ? "#7f7150" : dark,
  );
  both(paint, slab(0.02, 0.05, 0.2, 0.13), dark, 2);
  // The coat, skirts to shoulders.
  saw(
    [
      [-0.25, 0.68],
      [0.25, 0.68],
      [0.23, 0.95],
      [-0.23, 0.95],
    ],
    cloth,
  );
  saw(
    [
      [-0.22, 0.93],
      [0.22, 0.93],
      [0.27, 1.36],
      [0.13, 1.46],
      [-0.13, 1.46],
      [-0.27, 1.36],
    ],
    cloth,
  );
  paint(
    [
      [-0.012, 0.68],
      [0.012, 0.68],
      [0.012, 1.42],
      [-0.012, 1.42],
    ],
    shade,
  );
  for (const y of [1.03, 1.29, 1.38]) paint(round(0.035, y, 0.014, 0.014, 8), "#c7ad62", 2);
  both(
    paint,
    [
      [0.01, 1.45],
      [0.13, 1.45],
      [0.07, 1.37],
    ],
    shade,
    2,
  );
  // Head and neck.
  saw(
    [
      [-0.06, 1.43],
      [0.06, 1.43],
      [0.06, 1.52],
      [-0.06, 1.52],
    ],
    head,
  );
  saw(round(0, 1.6, 0.112, 0.135), head);
  both(paint, slab(0.028, 1.6, 0.062, 1.618), dark);
  paint(
    [
      [-0.018, 1.545],
      [0.018, 1.545],
      [0.006, 1.6],
      [-0.006, 1.6],
    ],
    "#b98f68",
  );
  if (friend) {
    // A soft cap, a smile, both hands up, and white all over him.
    saw(
      [
        [-0.13, 1.66],
        [0.13, 1.66],
        [0.15, 1.72],
        [0.1, 1.77],
        [-0.1, 1.77],
        [-0.15, 1.72],
      ],
      "#a08f63",
    );
    paint(
      [
        [-0.13, 1.645],
        [0.13, 1.645],
        [0.12, 1.672],
        [-0.12, 1.672],
      ],
      "#6d5a3a",
    );
    paint(
      [
        [-0.045, 1.532],
        [-0.02, 1.517],
        [0.02, 1.517],
        [0.045, 1.532],
        [0.02, 1.527],
        [-0.02, 1.527],
      ],
      "#8d4a3c",
    );
    both(
      saw,
      [
        [0.2, 1.38],
        [0.26, 1.28],
        [0.43, 1.6],
        [0.35, 1.66],
      ],
      cloth,
    );
    both(saw, round(0.41, 1.71, 0.058, 0.08, 10), head);
    both(
      paint,
      [
        [0.262, 1.473],
        [0.345, 1.433],
        [0.39, 1.52],
        [0.307, 1.563],
      ],
      "#f1ead8",
      2,
    );
    paint(strap(-0.2, 1.42, 0.16, 0.92, 0.05), "#e5dcc3", 2);
    paint(slab(-0.02, 0.76, 0.25, 1.03), "#f1ead8", 3);
    paint(slab(0.09, 0.8, 0.14, 0.99), "#b23a2e", 4);
    paint(slab(0.02, 0.87, 0.21, 0.92), "#b23a2e", 4);
  } else {
    // Belt and pouches, a rifle across him, and the helmet that says who he is.
    paint(slab(-0.232, 0.92, 0.232, 0.98), "#3f3427", 2);
    paint(slab(-0.035, 0.915, 0.035, 0.985), "#b7a469", 3);
    both(paint, slab(0.08, 0.9, 0.2, 0.99), "#54442f", 3);
    paint(
      [
        [-0.05, 1.53],
        [0.05, 1.53],
        [0.035, 1.55],
        [-0.035, 1.55],
      ],
      "#5a3e26",
      2,
    );
    both(
      saw,
      [
        [0.2, 1.38],
        [0.28, 1.34],
        [0.31, 1.08],
        [0.22, 1.06],
      ],
      cloth,
    );
    paint(strap(-0.29, 1.12, -0.02, 1.02, 0.1), shade, 2);
    paint(strap(0.29, 1.13, 0.06, 1.26, 0.1), shade, 2);
    saw(strap(-0.24, 0.86, 0.33, 1.56, 0.055), "#7b5330");
    paint(strap(-0.25, 0.85, -0.1, 1.03, 0.1), "#7b5330", 3);
    paint(strap(0.1, 1.3, 0.33, 1.58, 0.022), dark, 4);
    paint(round(-0.03, 1.03, 0.05), head, 5);
    paint(round(0.08, 1.24, 0.05), head, 5);
    paint(round(0, 1.17, 0.1), "#f1ead8", 6);
    paint(round(0, 1.17, 0.042), "#b23a2e", 7);
    saw(
      [
        [-0.165, 1.63],
        [0.165, 1.63],
        [0.15, 1.68],
        [0.12, 1.77],
        [0.06, 1.815],
        [-0.06, 1.815],
        [-0.12, 1.77],
        [-0.15, 1.68],
      ],
      "#59665a",
    );
    paint(
      [
        [-0.165, 1.625],
        [0.165, 1.625],
        [0.15, 1.66],
        [-0.15, 1.66],
      ],
      "#475248",
      2,
    );
  }
  // The batten up his back and the trough he stands in.
  board.beam("wood", [0, 0.02, t], [0, 1.4, t], 0.07, 0.045, "#7a5f3f");
  for (const z of [-0.07, 0.13]) trough.beam("wood", [-0.42, 0.06, z], [0.42, 0.06, z], 0.04, 0.12, "#8b6e49");
  for (const x of [-0.42, 0.42]) trough.beam("wood", [x, 0.06, -0.09], [x, 0.06, 0.15], 0.04, 0.12, "#6d5538");
  return { board, trough };
}
