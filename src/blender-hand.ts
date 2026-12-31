// The player's own hand made in Blender (art/hands.py): one skin and its bones,
// bent here to each of the poses in src/view-hand.ts, so the grips stay the
// same whichever hand is shown. A millisecond or two a pose.
import type { GlbPart } from "./glb-read";
import { type Bend, grain, type HandSide, type PackedMesh, skeleton, type ViewHandPose } from "./view-hand";

import { skinTile } from "./view-skin";

type V = readonly [number, number, number];
/** A turn and a move, twelve numbers: three columns, then where to. */
type Move = readonly number[];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** A bone's frame: -z along it, y out of the back of the hand. */
function frame(along: V, back: V): readonly [V, V, V] {
  const z = unit([-along[0], -along[1], -along[2]]),
    k = dot(back, z),
    y = unit([back[0] - z[0] * k, back[1] - z[1] * k, back[2] - z[2] * k]);
  return [cross(y, z), y, z];
}
/** What takes a bone from where it lies (`from`, `old`) to where the pose has it. */
function moveOf(from: V, old: readonly [V, V, V], to: V, now: readonly [V, V, V]): Move {
  const m = new Array<number>(12);
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 3; r++) m[c * 3 + r] = now[0][r] * old[0][c] + now[1][r] * old[1][c] + now[2][r] * old[2][c];
  for (let r = 0; r < 3; r++) m[9 + r] = to[r] - (m[r] * from[0] + m[3 + r] * from[1] + m[6 + r] * from[2]);
  return m;
}
const still: Move = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const fingers = ["index-finger", "middle-finger", "ring-finger", "pinky-finger", "thumb"];

function movesOf(bones: Record<string, number[]>, pose: ViewHandPose | Bend): Record<string, Move> {
  const at = (name: string): V => [bones[name][0], bones[name][1], bones[name][2]],
    back = (name: string): V => [bones[name][3], bones[name][4], bones[name][5]];
  const moves: Record<string, Move> = { wrist: still };
  skeleton(pose).digits.forEach((digit, f) => {
    const name = fingers[f],
      thumb = name === "thumb",
      parts = (
        thumb ? ["metacarpal", "phalanx-proximal", "phalanx-distal"] : ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal"]
      ).map((part) => `${name}-${part}`);
    digit.forEach((bone, i) => {
      const from = at(parts[i]),
        old = frame(sub(at(parts[i + 1] ?? `${name}-tip`), from), back(parts[i]));
      // The thumb's root stays in its own socket: moved, the skin round it folds.
      const start = thumb && !i ? from : bone.a;
      moves[parts[i]] = moveOf(from, old, start, frame(sub(bone.b, start), bone.back!));
    });
    moves[`${name}-tip`] = moves[parts[2]];
    if (thumb) return;
    // The bone inside the palm keeps its root and follows the knuckle.
    const palm = `${name}-metacarpal`,
      root = at(palm),
      up = back(palm);
    moves[palm] = moveOf(root, frame(sub(at(parts[0]), root), up), root, frame(sub(digit[0].a, root), up));
  });
  return moves;
}

/** Loose skin (the root of the thumb and its web) settles between its neighbours once the bones have bent it, where it would fold. */
function drawSmooth(points: Float32Array, indices: Uint16Array, slack: (i: number) => number, times = 10) {
  const count = points.length / 3,
    loose = Uint16Array.from({ length: count }, (_, i) => i).filter((i) => slack(i) > 0.004),
    place = new Int16Array(count).fill(-1);
  loose.forEach((v, k) => {
    place[v] = k;
  });
  const total = new Float32Array(loose.length * 4);
  for (let n = 0; n < times; n++) {
    total.fill(0);
    for (let t = 0; t < indices.length; t++) {
      const k = place[indices[t]];
      if (k < 0) continue;
      const next = indices[t % 3 === 2 ? t - 2 : t + 1] * 3;
      total[k * 4] += points[next];
      total[k * 4 + 1] += points[next + 1];
      total[k * 4 + 2] += points[next + 2];
      total[k * 4 + 3]++;
    }
    loose.forEach((v, k) => {
      const by = 0.5 * slack(v);
      for (let r = 0; r < 3; r++) points[v * 3 + r] += by * (total[k * 4 + r] / total[k * 4 + 3] - points[v * 3 + r]);
    });
  }
}

/** The hand's skin cut into pieces that each lie nearly flat, so that no crease of the picture is drawn out: which point each corner is, and where on the picture. */
interface Laid {
  from: Uint16Array;
  uvs: Float32Array;
  indices: Uint16Array;
}
const laid = new WeakMap<GlbPart, Laid>();
function layOut(hand: GlbPart): Laid {
  let made = laid.get(hand);
  if (made) return made;
  const { positions: P, indices } = hand,
    count = P.length / 3,
    out = new Float32Array(P.length);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k): V => [P[indices[t + k] * 3], P[indices[t + k] * 3 + 1], P[indices[t + k] * 3 + 2]]),
      n = cross(sub(b, a), sub(c, a));
    for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) out[indices[t + k] * 3 + r] += n[r];
  }
  const corner = new Map<number, number>(),
    from: number[] = [],
    uvs: number[] = [];
  const cut = Uint16Array.from(indices, (v, i) => {
    // The side its whole triangle faces most.
    const t = i - (i % 3),
      faces = [0, 1, 2].map((r) => out[indices[t] * 3 + r] + out[indices[t + 1] * 3 + r] + out[indices[t + 2] * 3 + r]),
      most = faces.reduce((best, f, r) => (Math.abs(f) > Math.abs(faces[best]) ? r : best), 0),
      key = most * count + v;
    let at = corner.get(key);
    if (at === undefined) {
      corner.set(key, (at = from.length));
      from.push(v);
      // Each side from a place of its own on the tile.
      uvs.push(P[v * 3 + (most ? 0 : 1)] / skinTile + most * 0.37, P[v * 3 + (most === 2 ? 1 : 2)] / skinTile + most * 0.61);
    }
    return at;
  });
  laid.set(hand, (made = { from: Uint16Array.from(from), uvs: Float32Array.from(uvs), indices: cut }));
  return made;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** `bend`: the pose as it closes round one gun (src/gun-holds.ts), in the light and shade of the pose it comes from. */
export function bendHand(hand: GlbPart, side: HandSide, pose: ViewHandPose, bend?: Bend): PackedMesh {
  const { bones, poses } = hand.extras as { bones: Record<string, number[]>; poses: ViewHandPose[] },
    named = movesOf(bones, bend ?? pose),
    moves = Object.keys(bones).map((name) => named[name]),
    { JOINTS_0: joints, WEIGHTS_0: weights } = hand.others,
    count = hand.positions.length / 3,
    flip = side === "left" ? -1 : 1;
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 4),
    indices = Uint16Array.from(hand.indices);
  for (let i = 0; i < count; i++) {
    const x = hand.positions[i * 3],
      y = hand.positions[i * 3 + 1],
      z = hand.positions[i * 3 + 2];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = weights[k] / 255;
      if (!w) continue;
      const m = moves[joints[k]];
      for (let r = 0; r < 3; r++) positions[i * 3 + r] += w * (m[r] * x + m[3 + r] * y + m[6 + r] * z + m[9 + r]);
    }
  }
  drawSmooth(positions, indices, (i) => hand.colors[i * 4 + 3]);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3];
    const n = cross(
      [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]],
      [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]],
    );
    for (const v of [a, b, c]) for (let r = 0; r < 3; r++) normals[v + r] += n[r];
  }
  const order = poses.indexOf(pose),
    shade = hand.others[`_SHADE_${order >> 2}`];
  for (let i = 0; i < count; i++) {
    const p: V = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]],
      n = unit([normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]);
    normals.set([n[0] * flip, n[1], n[2]], i * 3);
    positions[i * 3] *= flip;
    // How red, how pale and how dark (art/hands.py), under the soil of a trench.
    const [red, pale, dark] = [hand.colors[i * 4], hand.colors[i * 4 + 1], hand.colors[i * 4 + 2]],
      light = (0.4 + (0.6 * shade[i * 4 + (order & 3)]) / 255) * (0.86 + 0.14 * pale) * (1 - 0.8 * dark),
      dirt = 1 - (1 - pale * 0.6) * (0.13 * smooth(-0.1, 0.8, grain(p, 210)) + 0.07 * smooth(0, 0.8, grain(p, 640)));
    colors.set([light * dirt, light * dirt * (0.97 - 0.26 * red), light * dirt * (0.95 - 0.34 * red + 0.05 * pale), 1], i * 4);
  }
  const { from, uvs, indices: corners } = layOut(hand),
    each = (values: Float32Array, n: number) =>
      Float32Array.from({ length: from.length * n }, (_, i) => values[from[Math.floor(i / n)] * n + (i % n)]);
  // The left hand is the right one turned over.
  const turned = flip < 0 ? corners.map((_, i) => corners[i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i]) : corners;
  return { positions: each(positions, 3), normals: each(normals, 3), indices: turned, uvs, colors: each(colors, 4) };
}
