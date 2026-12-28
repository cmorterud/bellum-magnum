// Every flying and fallen chip in the battle: earth clods, chalk, brick, stone,
// splinters, leaves and shards. Presentation only. The pieces live in one
// list that src/debris-view.ts draws instanced, one draw per shade in use,
// instead of an entity (and a draw) per piece.
//
// Pieces that come to rest stay as litter for a while instead of shrinking
// away, so fought-over ground shows it. When the pool is full, the oldest
// litter gives way first, then the oldest piece still in the air.
import { advanceDebris, debrisPiece, debrisRadius, maxDebris, type Debris, type DebrisKind } from "./environment-effects";
import type { V3 } from "./engine/vec";

export const debrisRules = {
  pieces: maxDebris,
  // Seconds a piece may stay in the air before it is dropped anyway.
  airborne: 6,
  // Seconds fallen pieces lie about: ordinary debris, then bullet chips.
  litter: 40,
  chipLitter: 12,
  // Seconds to shrink away at the end.
  fade: 0.6,
  // Fallen pieces asked a frame if the ground is still under them, after a blast. All 600
  // at once held a frame up for 42 ms on Ypres (T4, 2026-12-28).
  rechecks: 60,
};

// Two shades a kind, picked per piece, so a pile never reads as one colour.
export const debrisColors: Record<DebrisKind, readonly [string, string]> = {
  earth: ["#67513a", "#4f3f2e"],
  chalk: ["#e2ddd0", "#c8c2b2"],
  sand: ["#b59a6c", "#9c8459"],
  stone: ["#9a8e7c", "#756a5e"],
  brick: ["#8c4a35", "#a2604a"],
  concrete: ["#9b9890", "#7f7c74"],
  wood: ["#9b8054", "#685039"],
  leaf: ["#687447", "#82814d"],
  metal: ["#4b4a46", "#6a665d"],
};

export interface DebrisSpawn {
  // Size and launch speed multipliers (bullet chips are about a third of a
  // blast's), and an upward kick on top.
  scale?: number;
  speed?: number;
  lift?: number;
  // Thrown back along this direction (a round's reverse path), not all round.
  toward?: V3;
  // Seconds the pieces lie once fallen.
  litter?: number;
}

export type DebrisChip = Debris & {
  tint: 0 | 1;
  // Its kind and which of the kind's two colours, "earth:0" (src/debris-view.ts).
  shade: string;
  litter: number;
  restedAt: number;
  // The state of the ground (terrainRevision) it was last seen to lie on.
  groundAt: number;
  // Where it lies, as the view wrote it: a fallen piece is worked out once,
  // not again for every frame in which some other piece moves.
  lying?: Float32Array;
};

export const debrisShade = (p: Pick<DebrisChip, "kind" | "tint">) => `${p.kind}:${p.tint}`;

export class DebrisField {
  pieces: DebrisChip[] = [];
  // Bumped whenever a piece is added, moved or removed, so the view can skip
  // rewriting its buffers while everything lies still.
  revision = 0;
  constructor(readonly capacity = debrisRules.pieces) {}

  spawn(at: V3, kind: DebrisKind, count: number, seed: number, options: DebrisSpawn = {}) {
    const scale = options.scale ?? 1,
      speed = options.speed ?? 1,
      lift = options.lift ?? 0;
    for (let i = 0; i < count; i++) {
      if (this.pieces.length >= this.capacity) this.evict();
      const piece = debrisPiece(at, kind, seed * 31 + i) as DebrisChip;
      for (const axis of ["x", "y", "z"] as const) {
        piece.size[axis] *= scale;
        piece.velocity[axis] *= speed;
      }
      piece.velocity.y += lift;
      const toward = options.toward;
      if (toward) {
        // Keep the spread, but throw it back out of the face that was struck.
        const n = Math.hypot(toward.x, toward.y, toward.z) || 1,
          along = (piece.velocity.x * toward.x) / n + (piece.velocity.z * toward.z) / n;
        if (along < 0) {
          piece.velocity.x -= (2 * along * toward.x) / n;
          piece.velocity.z -= (2 * along * toward.z) / n;
        }
      }
      piece.tint = (i % 2) as 0 | 1;
      piece.shade = debrisShade(piece);
      piece.litter = options.litter ?? debrisRules.litter;
      piece.restedAt = -1;
      piece.groundAt = -1;
      this.pieces.push(piece);
    }
    if (count > 0) this.revision++;
  }

  // Make room: the litter that has lain longest goes first.
  private evict() {
    let index = 0,
      oldest = Infinity;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (p.restedAt >= 0 && p.restedAt < oldest) {
        oldest = p.restedAt;
        index = i;
      }
    }
    this.pieces.splice(index, 1);
  }

  // Advance the pieces in the air; resting ones are only checked again when
  // the ground under them may have changed (terrainRevision), some a frame.
  advance(dt: number, ground: (x: number, z: number, y?: number) => number, terrainRevision = 0) {
    if (dt <= 0 || !this.pieces.length) return;
    let rechecks = debrisRules.rechecks;
    let changed = false;
    const kept: DebrisChip[] = [];
    for (const p of this.pieces) {
      if (p.resting && p.groundAt !== terrainRevision && rechecks > 0) {
        rechecks--;
        p.groundAt = terrainRevision;
        const floor = ground(p.at.x, p.at.z, p.at.y) + debrisRadius(p);
        if (p.at.y > floor + 0.03) {
          p.resting = false;
          p.restedAt = -1;
          p.lying = undefined;
          changed = true;
        }
      }
      if (!p.resting) {
        advanceDebris(p, dt, ground);
        changed = true;
        if (p.resting) {
          p.restedAt = p.age;
          p.groundAt = terrainRevision;
        }
      } else p.age += dt;
      const left = p.resting ? p.restedAt + p.litter - p.age : debrisRules.airborne - p.age;
      if (left <= 0) {
        changed = true;
        continue;
      }
      if (left < debrisRules.fade) changed = true;
      kept.push(p);
    }
    this.pieces = kept;
    if (changed) this.revision++;
  }

  // 1 while a piece is whole, shrinking to 0 over its last moments.
  static fade(p: DebrisChip) {
    const left = p.resting ? p.restedAt + p.litter - p.age : debrisRules.airborne - p.age;
    return Math.max(0, Math.min(1, left / debrisRules.fade));
  }

  clear() {
    if (this.pieces.length) this.revision++;
    this.pieces = [];
  }
}
