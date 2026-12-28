import type { V3 } from "./engine/vec";

// A shell-cut tree hangs a moment first: it creaks and leans a few degrees
// (shuddering as the last fibres tear), then goes over under its own weight
// (proposal item 7, 2026-12-09: a fall you can watch).
export const treeLeanTime = 0.7;
export const treeLeanAngle = 7;
export const treeFallTime = 0.95;
export const treeLandTime = treeLeanTime + treeFallTime;
export const treeSettleTime = 0.3;
export const maxFallingTrees = 8;
// The renderer draws debris from instanced pools (src/debris-field.ts); this
// is how many pieces can be in flight or lying about at once.
export const maxDebris = 600;

// Lean, accelerate under the tree's weight, then rebound once without penetrating soil.
export function treeFallPose(age: number) {
  const lean = Math.max(0, Math.min(1, age / treeLeanTime)),
    fall = age - treeLeanTime;
  const t = Math.max(0, Math.min(1, fall / treeFallTime));
  const bounce = Math.max(0, Math.min(1, (fall - treeFallTime) / treeSettleTime));
  const leaning = treeLeanAngle * lean * lean * (3 - 2 * lean) + (fall < 0 ? Math.sin(age * 38) * 0.6 * lean : 0);
  return {
    angle: fall < 0 ? leaning : treeLeanAngle + (90 - treeLeanAngle) * t ** 2.1 - Math.sin(bounce * Math.PI) * 3.5 * (1 - bounce),
    blend: t * t * (3 - 2 * t),
    landed: fall >= treeFallTime,
    finished: fall >= treeFallTime + treeSettleTime,
  };
}

export type DebrisKind = "earth" | "chalk" | "sand" | "wood" | "leaf" | "stone" | "brick" | "concrete" | "metal";
export type Debris = {
  at: V3;
  velocity: V3;
  rotation: V3;
  spin: V3;
  size: V3;
  kind: DebrisKind;
  age: number;
  life: number;
  resting: boolean;
};

export function debrisPiece(at: V3, kind: DebrisKind, seed: number): Debris {
  let n = seed + 1;
  const random = () => {
    const value = Math.sin(n++ * 127.1) * 43758.5453;
    return value - Math.floor(value);
  };
  const angle = random() * Math.PI * 2;
  const speed = 1.5 + random() * (kind === "leaf" ? 2 : 4);
  return {
    at: { ...at },
    velocity: {
      x: Math.cos(angle) * speed,
      y: 1.4 + random() * 4,
      z: Math.sin(angle) * speed,
    },
    rotation: { x: random() * 180, y: random() * 180, z: random() * 180 },
    spin: {
      x: random() * 360 - 180,
      y: random() * 360 - 180,
      z: random() * 360 - 180,
    },
    size:
      kind === "brick"
        ? {
            x: 0.14 + random() * 0.1,
            y: 0.06 + random() * 0.03,
            z: 0.07 + random() * 0.04,
          }
        : kind === "metal"
          ? { x: 0.08 + random() * 0.1, y: 0.012, z: 0.05 + random() * 0.06 }
          : kind === "stone" || kind === "concrete"
            ? {
                x: 0.22 + random() * 0.3,
                y: 0.18 + random() * 0.2,
                z: 0.2 + random() * 0.24,
              }
            : kind === "wood"
              ? {
                  x: 0.06 + random() * 0.06,
                  y: 0.2 + random() * 0.4,
                  z: 0.05 + random() * 0.05,
                }
              : kind === "leaf"
                ? { x: 0.12 + random() * 0.1, y: 0.025, z: 0.08 + random() * 0.08 }
                : {
                    x: 0.1 + random() * 0.13,
                    y: 0.08 + random() * 0.12,
                    z: 0.1 + random() * 0.13,
                  },
    kind,
    age: 0,
    life: kind === "wood" ? 3.8 : kind === "leaf" ? 4.2 : 2.6,
    resting: false,
  };
}

// Leaves, shards and bricks settle on their broad face.
const flatPieces = new Set<DebrisKind>(["leaf", "metal", "brick"]);
// How far a piece's centre sits above the surface it rests or lands on.
export function debrisRadius(piece: Debris) {
  return piece.resting && piece.kind === "wood"
    ? Math.max(piece.size.x, piece.size.z) / 2
    : piece.resting && flatPieces.has(piece.kind)
      ? piece.size.y / 2
      : Math.max(piece.size.x, piece.size.y, piece.size.z) / 2;
}

// A piece moves in steps this long, but in no more than so many a frame: with
// twelve of them after a slow frame, 600 pieces froze Verdun for 175 ms, which
// made the next frame slow in its turn (T4, 2026-12-28).
const debrisStep = 1 / 120,
  debrisSteps = 4;
// A piece this many metres above what is under it meets nothing before the next frame.
const debrisClear = 1;

export function advanceDebris(
  piece: Debris,
  dt: number,
  // The surface under a point; y is the piece's height, so floors and rubble
  // above it are ignored and those below it catch it.
  ground: (x: number, z: number, y?: number) => number,
) {
  const steps = Math.max(1, Math.min(debrisSteps, Math.round(Math.min(0.1, dt) / debrisStep)));
  const h = Math.min(0.1, Math.max(0, dt)) / steps;
  if (dt <= 0) return Math.max(0, Math.min(1, (piece.life - piece.age) / 0.45));
  // Asking for the ground is the costly part, so a piece in the air asks once a
  // step, and once a frame while it is well above it.
  let below: number | undefined;
  for (let i = 0; i < steps; i++) {
    const radius = debrisRadius(piece);
    piece.age += h;
    if (piece.resting) {
      const floor = ground(piece.at.x, piece.at.z, piece.at.y) + radius;
      if (piece.at.y > floor + 0.03) piece.resting = false;
      else {
        piece.at.y = floor;
        continue;
      }
    }
    const drag = Math.exp(-(piece.kind === "leaf" ? 1.8 : 0.35) * h);
    piece.velocity.x *= drag;
    piece.velocity.z *= drag;
    piece.velocity.y -= (piece.kind === "leaf" ? 3.2 : 10) * h;
    const x = piece.at.x + piece.velocity.x * h,
      z = piece.at.z + piece.velocity.z * h;
    if (below === undefined || piece.at.y - below < debrisClear) below = ground(x, z, piece.at.y) + radius;
    let surface = below;
    if (surface > piece.at.y + 0.06) {
      piece.velocity.x *= -0.25;
      piece.velocity.z *= -0.25;
      surface = ground(piece.at.x, piece.at.z, piece.at.y) + radius;
    } else {
      piece.at.x = x;
      piece.at.z = z;
    }
    piece.at.y += piece.velocity.y * h;
    if (piece.at.y <= surface) {
      piece.at.y = surface;
      piece.velocity.y = Math.abs(piece.velocity.y) * (piece.kind === "wood" ? 0.28 : 0.16);
      piece.velocity.x *= 0.5;
      piece.velocity.z *= 0.5;
      piece.spin.x *= 0.4;
      piece.spin.y *= 0.4;
      piece.spin.z *= 0.4;
      if (piece.velocity.y < 0.45) {
        piece.resting = true;
        piece.velocity = { x: 0, y: 0, z: 0 };
        piece.spin = { x: 0, y: 0, z: 0 };
        if (piece.kind === "wood") {
          piece.rotation.x = 90;
          piece.rotation.z = 0;
          piece.at.y = ground(piece.at.x, piece.at.z, piece.at.y) + Math.max(piece.size.x, piece.size.z) / 2;
        } else if (flatPieces.has(piece.kind)) {
          piece.rotation.x = piece.rotation.z = 0;
          piece.at.y = ground(piece.at.x, piece.at.z, piece.at.y) + piece.size.y / 2;
        }
      }
    }
    for (const axis of ["x", "y", "z"] as const) piece.rotation[axis] += piece.spin[axis] * h;
  }
  return Math.max(0, Math.min(1, (piece.life - piece.age) / 0.45));
}
