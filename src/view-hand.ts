// The player's own hands, seen close in first person: one skin over real
// bones instead of a glove of separate tubes. Each pose bends a skeleton of
// finger bones, the flesh round it is a smooth blend of capsules, and one
// closed mesh is drawn over that, its creases, knuckles and nails tinted in
// the vertex colours.
//
// A hand is built about its wrist, palm down, fingers along -z, and the right
// hand's thumb on -x (the left hand is its mirror image). `viewGrips` says
// how each pose holds a thing: how the hand is turned in the grip's own frame
// (the weapon's: x right, y up, -z to the muzzle), and which point of the
// hand lies on the grip point. The forearm then ends at the wrist, behind
// the grip, where a wrist belongs (src/render/view-arms.ts).
type V = readonly [number, number, number];
export type HandSide = "left" | "right";
// The right hand moves between these as it fires ("trigger"), works the bolt
// ("pinch"), thumbs a clip home ("press"), throws or beckons. The left cradles
// the fore-end; both plant on a ledge and close on a flag staff ("fist").
export type ViewHandPose = "grip" | "trigger" | "pinch" | "press" | "beckon" | "grenade" | "plant" | "cradle" | "fist";

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Knuckles, bone lengths and flesh of the four fingers, index first (metres).
// The measures are an average man's: 19 cm from wrist to fingertip, the palm
// 11 of them; 9 cm across the knuckles, 6 across the wrist; fingers 2 cm wide
// at the middle joint and 1.6 at the nail. `radii` are half widths at the
// knuckle, the two joints and the tip.
const fingerBones: { knuckle: V; bones: V; radii: readonly [number, number, number, number]; splay: number }[] = [
  { knuckle: [-0.0315, 0, -0.091], bones: [0.043, 0.025, 0.021], radii: [0.0112, 0.0104, 0.0092, 0.0083], splay: -5 },
  { knuckle: [-0.0105, 0.004, -0.095], bones: [0.047, 0.029, 0.022], radii: [0.0112, 0.0106, 0.0094, 0.0085], splay: -1 },
  { knuckle: [0.0108, 0.002, -0.09], bones: [0.044, 0.027, 0.022], radii: [0.0108, 0.01, 0.0089, 0.0081], splay: 3 },
  { knuckle: [0.0305, -0.004, -0.081], bones: [0.035, 0.02, 0.02], radii: [0.0098, 0.0089, 0.0079, 0.0072], splay: 8 },
];
const thumbRoot: V = [-0.019, -0.008, -0.02],
  thumbBones: V = [0.045, 0.032, 0.027],
  thumbRadii = [0.0155, 0.0128, 0.0118, 0.0104] as const;
// Digits are wider than they are deep, the more so toward the nail.
const fingerFlat: V = [1.04, 1.08, 1.18],
  thumbFlat: V = [1, 1.1, 1.3];

/** Degrees each finger bends at its three joints, and the way the thumb's three bones point. */
export interface Bend {
  fingers: readonly [V, V, V, V];
  thumb: readonly [V, V, V];
  /** Degrees each finger leans to the little finger's side, if not as it does by itself. */
  lean?: readonly [number, number, number, number];
  /** The way the thumbnail faces: away from the fingers, unless it lies along something. */
  nail?: V;
}
const same = (v: V): readonly [V, V, V, V] => [v, v, v, v];
const wrapThumb: Bend["thumb"] = [
  [-0.62, -0.42, -0.66],
  [-0.3, -0.72, -0.62],
  [0.12, -0.86, -0.5],
];
const pinchThumb: Bend["thumb"] = [
  [-0.55, -0.5, -0.67],
  [-0.2, -0.42, -0.88],
  [-0.05, -0.25, -0.97],
];
const bends: Record<ViewHandPose, Bend> = {
  grip: {
    fingers: [
      [48, 72, 38],
      [55, 74, 40],
      [58, 76, 40],
      [62, 76, 40],
    ],
    thumb: wrapThumb,
  },
  // First finger along the guard and onto the trigger.
  trigger: {
    fingers: [
      [22, 44, 24],
      [55, 74, 40],
      [58, 76, 40],
      [62, 76, 40],
    ],
    thumb: wrapThumb,
  },
  // Bolt knob or clip between thumb and first finger, the rest half closed.
  pinch: {
    fingers: [
      [42, 48, 22],
      [52, 60, 30],
      [60, 68, 34],
      [66, 70, 36],
    ],
    thumb: pinchThumb,
  },
  // Thumb down on the rounds, the fingers steadying the far side.
  press: {
    fingers: [
      [46, 76, 40],
      [54, 80, 42],
      [60, 82, 42],
      [66, 82, 42],
    ],
    thumb: [
      [-0.72, -0.4, -0.57],
      [-0.42, -0.5, -0.76],
      [-0.14, -0.86, -0.48],
    ],
  },
  beckon: {
    fingers: [
      [12, 20, 12],
      [15, 24, 14],
      [18, 28, 16],
      [22, 30, 16],
    ],
    thumb: [
      [-0.72, -0.2, -0.66],
      [-0.5, -0.2, -0.84],
      [-0.35, -0.2, -0.9],
    ],
  },
  // Round a bomb the size of a fist.
  grenade: {
    fingers: [
      [30, 48, 30],
      [32, 50, 32],
      [34, 50, 32],
      [36, 48, 30],
    ],
    thumb: [
      [-0.62, -0.6, -0.5],
      [-0.2, -0.82, -0.54],
      [0.1, -0.82, -0.56],
    ],
  },
  // Flat on a ledge.
  plant: {
    fingers: [
      [2, 10, 6],
      [2, 9, 6],
      [2, 9, 6],
      [3, 11, 7],
    ],
    thumb: [
      [-0.8, -0.14, -0.58],
      [-0.55, -0.06, -0.83],
      [-0.4, -0.02, -0.92],
    ],
  },
  // Palm up under the fore-end, fingers up its far side, thumb along the near one.
  cradle: {
    fingers: [
      [34, 42, 24],
      [36, 44, 24],
      [38, 44, 26],
      [42, 42, 26],
    ],
    thumb: [
      [-0.77, -0.59, -0.25],
      [-0.49, -0.62, -0.61],
      [-0.3, -0.42, -0.86],
    ],
    nail: [-0.34, -0.71, 0.62],
  },
  fist: {
    fingers: same([68, 84, 44]),
    thumb: [
      [-0.5, -0.6, -0.62],
      [0.1, -0.82, -0.56],
      [0.72, -0.5, -0.48],
    ],
  },
};

export interface Bone {
  a: V;
  b: V;
  ra: number;
  rb: number;
  /** How much wider than deep it is, and the way its back faces. */
  flat?: number;
  back?: V;
}
export interface Skeleton {
  // The palm and wrist, blended softly into one another.
  palm: Bone[];
  // Each finger's bones, then the thumb's.
  digits: Bone[][];
  // Outward (back of the hand) direction of each digit's bones.
  backs: V[][];
}
export const bendOf = (pose: ViewHandPose): Bend => bends[pose];
export function skeleton(pose: ViewHandPose | Bend): Skeleton {
  const bend = typeof pose === "string" ? bends[pose] : pose,
    digits: Bone[][] = [],
    backs: V[][] = [];
  fingerBones.forEach(({ knuckle, bones, radii, splay }, f) => {
    let at = knuckle,
      angle = 0;
    // Curled fingers close together; only an open hand spreads them.
    const spread = ((bend.lean?.[f] ?? splay * (1 - 0.9 * clamp(bend.fingers[f][0] / 50))) * Math.PI) / 180;
    const chain: Bone[] = [],
      back: V[] = [];
    bones.forEach((length, i) => {
      angle += (bend.fingers[f][i] * Math.PI) / 180;
      const dir: V = [Math.sin(spread) * Math.cos(angle), -Math.sin(angle), -Math.cos(spread) * Math.cos(angle)];
      const to = add(at, dir, length - (i === 2 ? radii[3] * 0.8 : 0));
      const out: V = [0, Math.cos(angle), -Math.sin(angle)];
      chain.push({ a: at, b: to, ra: radii[i], rb: radii[i + 1], flat: fingerFlat[i], back: out });
      back.push(out);
      at = to;
    });
    digits.push(chain);
    backs.push(back);
  });
  let at = thumbRoot;
  const thumb: Bone[] = [],
    thumbBack: V[] = [];
  bend.thumb.forEach((d, i) => {
    const dir = unit(d),
      to = add(at, dir, thumbBones[i] - (i === 2 ? 0.009 : 0));
    // The thumbnail faces away from the fingers.
    const out = unit(cross(cross(dir, bend.nail ?? [-0.75, 0.66, 0]), dir));
    thumb.push({ a: at, b: to, ra: thumbRadii[i], rb: thumbRadii[i + 1], flat: thumbFlat[i], back: out });
    thumbBack.push(out);
    at = to;
  });
  digits.push(thumb);
  backs.push(thumbBack);
  const between = (a: V, b: V, t: number) => add(a, sub(b, a), t),
    [index] = fingerBones,
    ball = thumb[0].b;
  const palm: Bone[] = [
    // The wrist, broader than deep, rounded about the joint: the forearm carries it
    // on into the cuff (src/view-sleeve.ts), so a bent wrist shows no stump.
    { a: [-0.0105, 0, 0.002], b: [-0.013, 0, -0.012], ra: 0.0195, rb: 0.0185 },
    { a: [0.0105, 0, 0.002], b: [0.013, 0, -0.012], ra: 0.0195, rb: 0.0178 },
    ...fingerBones.map(
      ({ knuckle, radii }, i): Bone => ({
        a: [-0.0155 + i * 0.0102, -0.001, -0.012],
        b: knuckle,
        ra: 0.0145,
        rb: radii[0] * 1.12,
      }),
    ),
    // The heel of the hand below the little finger, the palm's own flesh, and
    // the pads under the knuckles.
    { a: [0.017, -0.008, -0.018], b: [0.03, -0.009, -0.06], ra: 0.0155, rb: 0.012 },
    { a: [-0.004, -0.006, -0.03], b: [0.004, -0.006, -0.075], ra: 0.013, rb: 0.012 },
    { a: [-0.026, -0.008, -0.083], b: [0.026, -0.01, -0.076], ra: 0.0098, rb: 0.009 },
    // The muscle at the root of the thumb.
    { a: [-0.012, -0.012, -0.016], b: between(thumbRoot, ball, 0.66), ra: 0.0165, rb: 0.0128 },
    // The web from the thumb across to the first finger, thinning to its edge.
    ...[0.4, 0.64, 0.86].map(
      (t, i): Bone => ({
        a: between(thumbRoot, ball, t),
        b: between([-0.0155, -0.003, -0.012], index.knuckle, 0.42 + i * 0.17),
        ra: 0.0118 - i * 0.0026,
        rb: 0.0125 - i * 0.0018,
      }),
    ),
    // Skin joins the fingers for the first fifth of the way to the next joint.
    ...digits.slice(0, 3).map((chain, f): Bone => {
      const next = digits[f + 1][0];
      return { a: between(chain[0].a, chain[0].b, 0.18), b: between(next.a, next.b, 0.2), ra: 0.0074, rb: 0.0072 };
    }),
  ];
  return { palm, digits, backs };
}

const blend = (a: number, b: number, k: number) => {
  const d = a - b,
    h = k - (d < 0 ? -d : d),
    low = d < 0 ? a : b;
  return h > 0 ? low - (h * h * 0.25) / k : low;
};
// Distance to the skin. This runs a few hundred thousand times a pose, so the
// bones are flattened first and a digit out of reach is passed over whole.
function flesh({ palm, digits }: Skeleton) {
  const flat = [...palm, ...digits.flat()],
    bones = new Float64Array(flat.length * 13);
  flat.forEach(({ a, b, ra, rb, flat = 1, back = [0, 0, 0] }, i) => {
    const d = sub(b, a);
    bones.set([...a, ...d, 1 / dot(d, d), ra, rb - ra, ...back, flat], i * 13);
  });
  const capsule = (x: number, y: number, z: number, i: number) => {
    const o = i * 13,
      dx = bones[o + 3],
      dy = bones[o + 4],
      dz = bones[o + 5],
      px = x - bones[o],
      py = y - bones[o + 1],
      pz = z - bones[o + 2];
    let t = (px * dx + py * dy + pz * dz) * bones[o + 6];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    let ex = px - dx * t,
      ey = py - dy * t,
      ez = pz - dz * t;
    const radius = bones[o + 7] + bones[o + 8] * t,
      flat = bones[o + 12];
    if (flat === 1) return Math.sqrt(ex * ex + ey * ey + ez * ez) - radius;
    // Stretch space along the digit's back; dividing by the stretch keeps the
    // answer no more than the true distance, which the mesher relies on.
    const bx = bones[o + 9],
      by = bones[o + 10],
      bz = bones[o + 11],
      deep = (ex * bx + ey * by + ez * bz) * (flat - 1);
    ex += bx * deep;
    ey += by * deep;
    ez += bz * deep;
    return (Math.sqrt(ex * ex + ey * ey + ez * ez) - radius) / flat;
  };
  // A ball round each digit.
  const balls = digits.map((chain) => {
    const middle = add(chain[0].a, sub(chain[2].b, chain[0].a), 0.5);
    const radius = Math.max(...chain.flatMap((bone) => [bone.a, bone.b]).map((p) => Math.sqrt(dot(sub(p, middle), sub(p, middle)))));
    return [...middle, radius + chain[0].ra];
  });
  const palms = palm.length;
  // And one round each bone of the palm.
  const reach = new Float64Array(palms * 4);
  palm.forEach(({ a, b, ra, rb }, i) => {
    const d = sub(b, a);
    reach.set([...add(a, d, 0.5), Math.sqrt(dot(d, d)) / 2 + Math.max(ra, rb)], i * 4);
  });
  return (x: number, y: number, z: number) => {
    let hand = 1;
    for (let i = 0; i < palms; i++) {
      // Too far off to change the blend: passed over.
      const o = i * 4,
        bx = x - reach[o],
        by = y - reach[o + 1],
        bz = z - reach[o + 2],
        near = hand + 0.011 + reach[o + 3];
      if (near < 0 || bx * bx + by * by + bz * bz < near * near) hand = blend(hand, capsule(x, y, z, i), 0.011);
    }
    let ends = 1;
    for (let d = 0; d < balls.length; d++) {
      const ball = balls[d],
        bx = x - ball[0],
        by = y - ball[1],
        bz = z - ball[2],
        apart = Math.sqrt(bx * bx + by * by + bz * bz) - ball[3];
      if (apart > hand + 0.016 && apart > 0) continue;
      const first = palms + d * 3,
        root = capsule(x, y, z, first);
      // Only a digit's first bone grows out of the palm: a curled fingertip
      // rests on the palm without melting into it.
      hand = blend(hand, root, d === 4 ? 0.016 : 0.007);
      const end = blend(blend(root, capsule(x, y, z, first + 1), 0.003), capsule(x, y, z, first + 2), 0.003);
      if (end < ends) ends = end;
    }
    return blend(hand, ends, 0.0014);
  };
}

export interface ViewMesh {
  positions: number[];
  normals: number[];
  indices: number[];
  uvs: number[];
  /** Linear RGBA the material's own tint is multiplied by. */
  colors: number[];
}
/** The same in few bytes. As lists of numbers the twelve hands were a fifteenth of all the objects a battle keeps. */
export interface PackedMesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array;
  uvs: Float32Array;
  colors: Float32Array;
}
export const packMesh = ({ positions, normals, indices, uvs, colors }: ViewMesh): PackedMesh => ({
  positions: Float32Array.from(positions),
  normals: Float32Array.from(normals),
  indices: positions.length / 3 > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices),
  uvs: Float32Array.from(uvs),
  colors: Float32Array.from(colors),
});
const cell = 0.0032,
  block = 5;

/** The last pose made: a pose that both hands take is made once, and turned over for the left. */
let made: { pose: ViewHandPose; right: ViewMesh } | undefined;
export function viewHandGeometry(side: HandSide, pose: ViewHandPose): ViewMesh {
  if (made?.pose !== pose) made = { pose, right: rightHand(pose) };
  const { positions, normals, indices, uvs, colors } = made.right;
  if (side === "right") return made.right;
  const over = (v: number, i: number) => (i % 3 ? v : -v);
  return {
    positions: positions.map(over),
    normals: normals.map(over),
    // Each triangle the other way round.
    indices: indices.map((_, i) => indices[i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i]),
    uvs,
    colors,
  };
}
/** A closed skin over the pose's flesh (naive surface nets), about the wrist. */
function rightHand(pose: ViewHandPose): ViewMesh {
  const bones = skeleton(pose),
    field = flesh(bones);
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (const bone of [...bones.palm, ...bones.digits.flat()])
    for (const [end, r] of [
      [bone.a, bone.ra],
      [bone.b, bone.rb],
    ] as const)
      for (let k = 0; k < 3; k++) {
        low[k] = Math.min(low[k], end[k] - r - cell * 3);
        high[k] = Math.max(high[k], end[k] + r + cell * 3);
      }
  const size = low.map((v, k) => Math.ceil((high[k] - v) / cell / block) * block + 1),
    [nx, ny, nz] = size;
  // Corner distances, only where a block of cells can touch the skin.
  const values = new Float32Array(nx * ny * nz).fill(1),
    index = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const reach = (block * cell * Math.sqrt(3)) / 2 + 0.001,
    live: [number, number, number][] = [];
  for (let z = 0; z < nz - 1; z += block)
    for (let y = 0; y < ny - 1; y += block)
      for (let x = 0; x < nx - 1; x += block) {
        const half = block / 2;
        if (Math.abs(field(low[0] + (x + half) * cell, low[1] + (y + half) * cell, low[2] + (z + half) * cell)) > reach) continue;
        live.push([x, y, z]);
        for (let k = z; k <= z + block; k++)
          for (let j = y; j <= y + block; j++)
            for (let i = x; i <= x + block; i++) {
              const at = index(i, j, k);
              if (values[at] === 1) values[at] = field(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
            }
      }
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1),
    points: V[] = [],
    indices: number[] = [];
  for (const [bx, by, bz] of live)
    for (let z = bz; z < bz + block; z++)
      for (let y = by; y < by + block; y++)
        for (let x = bx; x < bx + block; x++) {
          const base = index(x, y, z);
          let under = 0;
          for (let c = 0; c < 8; c++) if (values[base + (c & 1) + (c & 2 ? nx : 0) + (c & 4 ? nx * ny : 0)] < 0) under++;
          if (!under || under === 8) continue;
          let crossings = 0,
            sx = 0,
            sy = 0,
            sz = 0;
          for (let c = 0; c < 8; c++)
            for (let axis = 0; axis < 3; axis++) {
              if (c & (1 << axis)) continue;
              const o = c | (1 << axis),
                ax = c & 1,
                ay = (c >> 1) & 1,
                az = c >> 2;
              const a = values[index(x + ax, y + ay, z + az)],
                b = values[index(x + (o & 1), y + ((o >> 1) & 1), z + (o >> 2))];
              if (a < 0 === b < 0) continue;
              const t = a / (a - b);
              crossings++;
              sx += ax + (axis === 0 ? t : 0);
              sy += ay + (axis === 1 ? t : 0);
              sz += az + (axis === 2 ? t : 0);
            }
          vertexAt[base] = points.length;
          points.push([low[0] + (x + sx / crossings) * cell, low[1] + (y + sy / crossings) * cell, low[2] + (z + sz / crossings) * cell]);
        }
  const step = [1, nx, nx * ny];
  for (const [bx, by, bz] of live)
    for (let z = bz; z < bz + block; z++)
      for (let y = by; y < by + block; y++)
        for (let x = bx; x < bx + block; x++) {
          const at = index(x, y, z),
            inside = values[at] < 0;
          for (let axis = 0; axis < 3; axis++) {
            if (inside === values[at + step[axis]] < 0) continue;
            const u = step[(axis + 1) % 3],
              v = step[(axis + 2) % 3];
            const [a, b, c, d] = [vertexAt[at], vertexAt[at - u], vertexAt[at - u - v], vertexAt[at - v]];
            if (a < 0 || b < 0 || c < 0 || d < 0) continue;
            if (inside) indices.push(a, b, c, a, c, d);
            else indices.push(a, c, b, a, d, c);
          }
        }
  const mesh: ViewMesh = { positions: [], normals: [], indices, uvs: [], colors: [] },
    e = 0.0014;
  for (const p of points) {
    // The gradient from four corners of a small tetrahedron.
    const a = field(p[0] + e, p[1] - e, p[2] - e),
      b = field(p[0] - e, p[1] - e, p[2] + e),
      c = field(p[0] - e, p[1] + e, p[2] - e),
      d = field(p[0] + e, p[1] + e, p[2] + e);
    const n = unit([a - b - c + d, c + d - a - b, b + d - a - c]);
    mesh.positions.push(...p);
    mesh.normals.push(...n);
    // One slanted projection: skin has no weave to stretch.
    mesh.uvs.push(clamp((p[0] + p[1] * 0.6 + 0.12) / 0.24), clamp((p[2] + p[1] * 0.4 + 0.24) / 0.32));
    // How open the skin is to the light here: folds and the gaps between fingers are dark.
    const open = clamp(field(p[0] + n[0] * 0.009, p[1] + n[1] * 0.009, p[2] + n[2] * 0.009) / 0.009);
    mesh.colors.push(...skinShade(p, n, open, bones), 1);
  }
  return mesh;
}

export const grain = (p: V, scale: number) =>
  (Math.sin(p[0] * scale + Math.sin(p[2] * scale * 1.3) * 1.7) +
    Math.sin(p[1] * scale * 1.1 + Math.sin(p[0] * scale * 0.9) * 1.9) +
    Math.sin(p[2] * scale * 0.8 + Math.sin(p[1] * scale * 1.2) * 1.3)) /
  3;
function skinShade(p: V, n: V, open: number, { digits, backs }: Skeleton): V {
  const occlusion = 0.34 + 0.66 * open ** 1.2,
    dirt = 1 - 0.13 * smooth(-0.1, 0.8, grain(p, 210)) - 0.07 * smooth(0, 0.8, grain(p, 640));
  let r = occlusion * dirt,
    g = r * (0.94 + 0.06 * open),
    b = r * (0.9 + 0.1 * open);
  digits.forEach((chain, d) => {
    chain.forEach((bone, i) => {
      const back = backs[d][i],
        from = sub(p, bone.a),
        near = Math.sqrt(dot(from, from)),
        facing = dot(n, back);
      // Knuckles: redder, with creases across the back of the joint.
      if (near < bone.ra * 1.7 && facing > 0.2) {
        const w = smooth(bone.ra * 1.7, bone.ra * 0.8, near) * smooth(0.2, 0.7, facing);
        g *= 1 - 0.13 * w;
        b *= 1 - 0.15 * w;
        if (i) {
          const along = dot(from, unit(sub(bone.b, bone.a))),
            crease = Math.abs(Math.sin(along * 900)) ** 6 * w * 0.16;
          r *= 1 - crease;
          g *= 1 - crease;
          b *= 1 - crease;
        }
      }
    });
    const tip = chain[2],
      axis = unit(sub(tip.b, tip.a)),
      length = Math.hypot(...sub(tip.b, tip.a)),
      back = backs[d][2],
      from = sub(p, tip.a),
      along = dot(from, axis) / length,
      across = Math.abs(dot(from, cross(axis, back))) / tip.rb;
    if (along < 0.3 || along > 1.7 || across > 1 || dot(n, back) < 0.25 || Math.hypot(...sub(p, tip.b)) > tip.rb * 2) return;
    // The nail: paler, with soil round its edge.
    const inside = Math.min(smooth(0.38, 0.5, along), smooth(0.92, 0.72, across), smooth(1.55, 1.35, along));
    const rim = smooth(0, 0.5, inside) * (1 - smooth(0.5, 1, inside));
    r = (r * (1 - inside) + 1.08 * dirt * inside) * (1 - 0.4 * rim);
    g = (g * (1 - inside) + 0.98 * dirt * inside) * (1 - 0.45 * rim);
    b = (b * (1 - inside) + 0.94 * dirt * inside) * (1 - 0.5 * rim);
  });
  return [r, g, b];
}

/**
 * How a pose holds a thing, in the grip's own frame: the way the fingers run
 * from the wrist (`along`), the way the palm faces, the point of the hand
 * (in its own frame, right-handed) that sits at `at` in the grip's frame.
 */
export interface ViewGrip {
  along: V;
  palm: V;
  hold: V;
  at: V;
}
const tipOf = (pose: ViewHandPose, digit: number) => skeleton(pose).digits[digit][2].b;
const pinched = (pose: ViewHandPose): V => {
  const a = tipOf(pose, 0),
    b = tipOf(pose, 4);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
};
// The hollow of the palm, on the skin.
const hollow: V = [0, -0.02, -0.062];
const fistHold: V = [0, -0.036, -0.082];
const rightGrip: ViewGrip = { along: [-0.12, -0.5, -0.86], palm: [-1, 0, 0], hold: hollow, at: [0.032, -0.008, 0.004] };
const grips: Record<ViewHandPose, ViewGrip> = {
  grip: rightGrip,
  trigger: rightGrip,
  pinch: { along: [-0.5, 0.12, -0.86], palm: [-0.5, -0.8, 0.2], hold: pinched("pinch"), at: [0, 0, 0] },
  press: { along: [-0.55, 0.1, -0.83], palm: [-0.35, -0.92, 0.1], hold: tipOf("press", 4), at: [0, -0.004, 0] },
  beckon: { along: [-0.83, -0.55, 0], palm: [-0.55, 0.83, 0], hold: hollow, at: [0, 0, 0] },
  grenade: { along: [-0.1, 0.93, -0.3], palm: [-0.62, -0.3, -0.72], hold: [0, -0.07, -0.075], at: [0, 0.035, -0.025] },
  plant: { along: [0, 0, -1], palm: [0, -1, 0], hold: [0, -0.016, -0.06], at: [0, -0.012, 0] },
  fist: { along: [0, -0.97, -0.25], palm: [-1, 0, 0], hold: fistHold, at: [0, 0, 0] },
  // Left hand only, already in its own (mirrored) sense: see viewGripFrame.
  cradle: { along: [0.72, 0.16, -0.68], palm: [0, 1, 0], hold: hollow, at: [0.032, -0.016, 0] },
};

export interface ViewGripFrame {
  /** Hand axes in the grip's frame, as columns: x, y (back of the hand), z (to the wrist). */
  x: V;
  y: V;
  z: V;
  /** The wrist in the grip's frame. */
  wrist: V;
}
// Every pose but the cradle is written for the right hand.
export const viewGripFrame = (side: HandSide, pose: ViewHandPose) => gripFrame(side, grips[pose], side === "left" && pose !== "cradle");
/** A grip worked out for one hand; `mirrored` when it is written for the other. */
export function gripFrame(side: HandSide, grip: ViewGrip, mirrored = false): ViewGripFrame {
  const flip = mirrored ? -1 : 1;
  const mirror = (v: V): V => [v[0] * flip, v[1], v[2]];
  const z = unit(mirror(grip.along).map((v) => -v) as unknown as V),
    facing = mirror(grip.palm).map((v) => -v) as unknown as V,
    y = unit(add(facing, z, -dot(facing, z))),
    x = cross(y, z);
  const hold: V = [grip.hold[0] * (side === "left" ? -1 : 1), grip.hold[1], grip.hold[2]],
    held = add(add(add([0, 0, 0], x, hold[0]), y, hold[1]), z, hold[2]);
  return { x, y, z, wrist: sub(mirror(grip.at), held) };
}
