// The shape of one of the dead: eleven parts of a soldier, each a few rings of
// a tube, that src/horde/body-shader.ts bends at the joints. Hundreds of them
// are drawn at once, so he is made plainly, and the cloth ends in rags.
// He looks down -z with his right hand at +x, as a soldier does.

/** Which part a corner belongs to; the shader knows them by these numbers. */
export const bodyPart = {
  hips: 0,
  chest: 1,
  head: 2,
  thighL: 3,
  thighR: 4,
  shinL: 5,
  shinR: 6,
  armL: 7,
  armR: 8,
  foreL: 9,
  foreR: 10,
} as const;
/** What it is made of. */
export const bodyKind = { cloth: 0, skin: 1, leather: 2, eye: 3, hollow: 4 } as const;
/** Metres up from the ground, and out from the middle, of what he bends at. */
export const bodyJoint = { knee: 0.5, hip: 0.93, waist: 1.02, neck: 1.47, shoulder: 1.41, elbow: 1.13, hipOut: 0.1, armOut: 0.215 };

export interface BodyMesh {
  positions: number[];
  normals: number[];
  /** Part, kind, how loose the cloth hangs here, and how dark the hollow. */
  bones: number[];
  indices: number[];
}
// A ring of a tube: how high, how wide and deep, and where its middle is.
type Ring = [y: number, rx: number, rz: number, x?: number, z?: number];

export function hordeBody(detail: "near" | "far"): BodyMesh {
  const near = detail === "near",
    mesh: BodyMesh = { positions: [], normals: [], bones: [], indices: [] };
  const corner = (p: number[], n: number[], bone: number[]) => {
    mesh.positions.push(...p);
    mesh.normals.push(...n);
    mesh.bones.push(...bone);
    return mesh.positions.length / 3 - 1;
  };
  // Rings run from the top down. `rag`: the last ring is torn into points this long.
  const tube = (part: number, kind: number, rings: Ring[], sides: number, opts: { rag?: number; loose?: number; open?: boolean } = {}) => {
    const n = near ? sides : Math.max(4, Math.ceil(sides / 2)),
      start = mesh.positions.length / 3;
    rings.forEach(([y, rx, rz, x = 0, z = 0], r) => {
      const last = r === rings.length - 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n,
          s = Math.sin(a),
          c = Math.cos(a),
          // Every other point hangs lower, by a length of its own.
          torn = last && opts.rag ? opts.rag * (i % 2 ? -0.35 : 0.25 + 0.75 * Math.abs(Math.sin(i * 12.9 + part * 4.1))) : 0,
          up = r ? (rings[r - 1][1] - rx) / Math.max(0.03, rings[r - 1][0] - y) : 0,
          l = Math.hypot(s / rx, c / rz);
        corner(
          [x + s * rx, y - torn, z + c * rz],
          [s / rx / l, Math.max(-0.5, Math.min(0.5, -up)) * -1, c / rz / l],
          [part, kind, opts.loose && last ? opts.loose : 0, 0],
        );
      }
    });
    for (let r = 0; r + 1 < rings.length; r++)
      for (let i = 0; i < n; i++) {
        const a = start + r * n + i,
          b = start + r * n + ((i + 1) % n);
        mesh.indices.push(a, a + n, b, b, a + n, b + n);
      }
    for (const [r, up] of [
      [0, 1],
      [rings.length - 1, -1],
    ] as const) {
      if (up < 0 && (opts.rag || opts.open)) continue;
      const [y, rx, rz, x = 0, z = 0] = rings[r],
        m = corner([x, y + up * Math.min(rx, rz) * 0.25, z], [0, up, 0], [part, kind, 0, 0]);
      for (let i = 0; i < n; i++) {
        const a = start + r * n + i,
          b = start + r * n + ((i + 1) % n);
        if (up > 0) mesh.indices.push(m, a, b);
        else mesh.indices.push(m, b, a);
      }
    }
  };
  const P = bodyPart,
    K = bodyKind,
    J = bodyJoint;
  // The tunic: a hollow chest under it, and its skirts in rags.
  tube(
    P.chest,
    K.cloth,
    [
      [1.475, 0.075, 0.075],
      [1.445, 0.17, 0.1],
      [1.36, 0.205, 0.125],
      [1.2, 0.18, 0.125],
      [1.02, 0.155, 0.11],
    ],
    10,
    { open: true },
  );
  tube(
    P.hips,
    K.cloth,
    [
      [1.06, 0.152, 0.108],
      [0.98, 0.165, 0.12],
      [0.86, 0.185, 0.14],
      [0.68, 0.21, 0.165],
    ],
    10,
    { rag: 0.16, loose: 1 },
  );
  // A belt, which is all that still fits.
  if (near)
    tube(
      P.hips,
      K.leather,
      [
        [1.045, 0.166, 0.122],
        [0.995, 0.17, 0.126],
      ],
      10,
      { open: true },
    );
  for (const [side, thigh, shin, arm, fore] of [
    [-1, P.thighL, P.shinL, P.armL, P.foreL],
    [1, P.thighR, P.shinR, P.armR, P.foreR],
  ] as const) {
    const hip = side * J.hipOut,
      out = side * J.armOut;
    tube(
      thigh,
      K.cloth,
      [
        [0.95, 0.088, 0.1, hip],
        [0.72, 0.08, 0.086, hip],
        [J.knee - 0.02, 0.062, 0.066, hip],
      ],
      6,
    );
    // One trouser leg is gone below the knee.
    tube(
      shin,
      side < 0 ? K.skin : K.cloth,
      [
        [J.knee + 0.02, 0.06, 0.064, hip],
        [0.34, 0.056, 0.064, hip, 0.012],
        [0.2, 0.044, 0.05, hip, 0.01],
      ],
      6,
    );
    tube(
      shin,
      K.leather,
      [
        [0.24, 0.056, 0.062, hip, 0.01],
        [0.1, 0.05, 0.062, hip],
        [0.0, 0.054, 0.13, hip, -0.05],
      ],
      6,
    );
    tube(
      arm,
      K.cloth,
      [
        [1.45, 0.05, 0.05, out - side * 0.03],
        [1.39, 0.064, 0.066, out],
        [J.elbow - 0.02, 0.05, 0.052, out],
      ],
      6,
    );
    // The sleeve ends in rags short of the wrist, a bare arm below.
    tube(
      fore,
      K.cloth,
      [
        [J.elbow + 0.02, 0.05, 0.052, out],
        [side < 0 ? 1.07 : 0.96, 0.056, 0.058, out],
      ],
      8,
      { rag: 0.07, loose: 0.3 },
    );
    tube(
      fore,
      K.skin,
      [
        [J.elbow, 0.034, 0.036, out],
        [0.94, 0.028, 0.03, out],
        [0.87, 0.022, 0.04, out],
        [0.79, 0.016, 0.042, out, -0.02],
      ],
      6,
    );
    // Fingers, spread and hooked.
    if (near)
      for (let f = 0; f < 4; f++) {
        const z = -0.056 + f * 0.022;
        tube(
          fore,
          K.skin,
          [
            [0.8, 0.008, 0.008, out, z],
            [0.74, 0.007, 0.007, out - side * 0.006, z * 1.5 - 0.01],
            [0.7, 0.003, 0.003, out - side * 0.03, z * 1.6 - 0.02],
          ],
          4,
        );
      }
  }
  // The head: a skull with little on it, bare or in what is left of a helmet (the shader takes that off some).
  tube(
    P.head,
    K.skin,
    [
      [1.53, 0.052, 0.055, 0, 0.01],
      [1.42, 0.056, 0.06, 0, 0.012],
    ],
    6,
    { open: true },
  );
  tube(
    P.head,
    K.skin,
    [
      [1.775, 0.045, 0.055, 0, 0.012],
      [1.735, 0.077, 0.095, 0, 0.008],
      [1.665, 0.082, 0.102, 0, 0.004],
      [1.6, 0.066, 0.088, 0, -0.008],
      [1.545, 0.05, 0.066, 0, -0.026],
      [1.505, 0.032, 0.036, 0, -0.05],
    ],
    10,
  );
  // A jaw that hangs open: a dark gap in front.
  const flat = (at: number[], w: number, h: number, kind: number, dark: number) => {
    const [x, y, z] = at,
      ids = [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h],
      ].map(([dx, dy]) => corner([x + dx, y + dy, z], [0, 0, -1], [P.head, kind, 0, dark]));
    mesh.indices.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
  };
  if (near) flat([0, 1.548, -0.096], 0.024, 0.023, K.hollow, 1);
  for (const side of [-1, 1]) {
    if (near) flat([side * 0.034, 1.655, -0.103], 0.021, 0.019, K.hollow, 1);
    // An eye: every corner at its middle, pushed out along its normal by the shader, further the further off he is.
    const at = [side * 0.034, 1.655, -0.107],
      round = near ? 8 : 4,
      middle = corner(at, [0, 0, -0.6], [P.head, K.eye, 0, 0]),
      rim = Array.from({ length: round }, (_, i) => (i / round) * Math.PI * 2).map((a) =>
        corner(at, [Math.cos(a), Math.sin(a), 0], [P.head, K.eye, 0, 0]),
      );
    rim.forEach((r, i) => mesh.indices.push(middle, rim[(i + 1) % round], r));
  }
  helmet(mesh, near ? 10 : 6);
  return mesh;
}

// What is left of a helmet: the shader knows it as leather on a head, and takes it off some.
function helmet(mesh: BodyMesh, sides: number) {
  const start = mesh.positions.length / 3,
    rings: [number, number, number][] = [
      [1.815, 0.03, 0.035],
      [1.79, 0.088, 0.1],
      [1.73, 0.112, 0.13],
      [1.68, 0.122, 0.145],
    ];
  for (const [y, rx, rz] of rings)
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        s = Math.sin(a),
        c = Math.cos(a);
      mesh.positions.push(s * rx, y - Math.max(0, c) * (y < 1.7 ? 0.05 : 0), c * rz + 0.01);
      const up = (y - 1.66) * 5,
        l = Math.hypot(s, c, up);
      mesh.normals.push(s / l, up / l, c / l);
      mesh.bones.push(bodyPart.head, bodyKind.leather, 0, 0.5);
    }
  for (let r = 0; r + 1 < rings.length; r++)
    for (let i = 0; i < sides; i++) {
      const a = start + r * sides + i,
        b = start + r * sides + ((i + 1) % sides);
      mesh.indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
}
