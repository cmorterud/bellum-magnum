// Sandbag walls stacked from bags made in Blender (art/sandbags.py), in the
// place of sandbagMesh (src/masonry-geometry.ts), which shows when no model came.
// The box under a wall is as it was: what stops a round, what a shell breaks
// and what an engineer puts back all go by that. The bags stay inside it, but
// for the few that lie at the foot of a wall half down.
//
// Only what can be seen is drawn: the outer side of the bags in a course, and
// the whole of those on top. Behind them stands a plain dark block, which is
// what shows in a gap, and which casts the shadow for them all.
import { scatterHash } from "./ground-scatter";
import type { Box } from "./map";
import { emptyProp, layBlock, layPart, linear, type PropMesh, shaded, turned } from "./prop-build";
import type { PropPart } from "./prop-parts";

export const bagModel = "sandbags";
type Wall = Pick<Box, "w" | "d" | "id">;

const clean = linear("#efe6d0"),
  dusty = linear("#d8cba9"),
  spilled = linear("#e2cf9f"),
  gap = linear("#5a4e39"),
  filling = linear("#c9b58a");

export const bagRules = {
  /** A course's height and a bag's length, near enough: both give a little to fill the wall. */
  course: 0.185,
  length: 0.52,
  /** The row on top. */
  top: 0.2,
  /** How far behind the bags' faces the dark block stands. */
  behind: 0.1,
  /** How far a corner bag's end keeps in from the wall's own, so that corners are round. */
  corner: 0.03,
};

/** Where a bag goes: turned about its middle, then moved, all in metres. */
interface Lay {
  x: number;
  y: number;
  z: number;
  /** Which way its face looks, in radians: 0 is +z. */
  yaw: number;
  /** Tipped along its length, and over its length. */
  tip?: number;
  roll?: number;
  scale: readonly [number, number, number];
  tint: readonly number[];
  /** Which of the four bags in the cloth's picture it wears (src/sandbag-cloth.ts), from 0 up to 1. */
  cloth: number;
  /** How far along its face it may reach either way, from its own middle. */
  from?: number;
  to?: number;
}

/** Moves a piece onto one of the picture's four bags. A front is marked for the lower left one, a top for the row above it. */
export function clothShift(group: string, cloth: number): readonly [number, number] {
  if (group === "sand") return [0, 0];
  // Few are torn, and not many mended.
  const n = cloth < 0.45 ? 0 : cloth < 0.49 ? 1 : cloth < 0.6 ? 2 : 3,
    row = n >> 1,
    top = !group.startsWith("front") && !group.startsWith("head");
  // The upper row stands half a bag along.
  return [(n & 1) * 0.5 + row * 0.25, top ? (row ? 0 : 0.5) : row * 0.5];
}

export function bagWallMesh(parts: ReadonlyMap<string, PropPart>, b: Wall, h: number, broken = false): PropMesh {
  const out = emptyProp(),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) | 0, 3);
  const chance = (k: number, salt = 0) => scatterHash(seed, k, salt, 11);
  const lay = (group: string, { x, y, z, yaw, tip, roll, cloth, ...how }: Lay) =>
    layPart(out, parts.get(group), {
      ...how,
      at: [x, y, z],
      turn: turned(yaw, tip, roll),
      shift: clothShift(group, cloth),
      fine: true,
    });

  const alongX = b.w >= b.d,
    long = Math.max(b.w, b.d),
    thick = Math.min(b.w, b.d),
    way = alongX ? 0 : Math.PI / 2,
    body = Math.max(0.1, h - bagRules.top * 0.78),
    courses = Math.max(1, Math.round(body / bagRules.course)),
    high = body / courses;
  // The block behind them all.
  const behind = bagRules.behind * (broken ? 1.5 : 1);
  layBlock(out, b.w / 2 - behind, b.d / 2 - behind, body - 0.02, gap, broken ? filling : gap);

  // Each course goes round the wall, its joints over the middle of the bags below.
  const faces = [
    { across: long, out: thick / 2, yaw: way },
    { across: thick, out: long / 2, yaw: way + Math.PI / 2 },
    { across: long, out: thick / 2, yaw: way + Math.PI },
    { across: thick, out: long / 2, yaw: way + (Math.PI * 3) / 2 },
  ];
  for (let c = 0; c < courses; c++) {
    const // Wet earth has climbed the lowest bags.
      damp = 0.76 + 0.24 * Math.min(1, (c * high + 0.1) / 0.45);
    faces.forEach((face, f) => {
      const whole = Math.max(1, Math.round(face.across / bagRules.length)),
        each = face.across / whole,
        // Every other course starts with half a bag, which is one laid end on.
        halves = whole > 1 && (c + (f % 2)) % 2 === 1;
      let from = -face.across / 2;
      const spans: number[] = halves
        ? [each / 2, ...Array.from({ length: whole - 1 }, () => each), each / 2]
        : Array.from({ length: whole }, () => each);
      spans.forEach((span, i) => {
        const k = c * 97 + f * 31 + i,
          end = span < bagRules.length * 0.72,
          // The faces sit up to 2 cm in, never out: the box is where they end.
          back = 0.004 + chance(k, 1) * 0.02,
          at = from + span / 2,
          rise = (chance(k, 2) - 0.5) * 0.012;
        from += span;
        // In a wall half down the last course has lost some.
        if (broken && c === courses - 1 && !(f % 2) && chance(k, 3) < 0.3) return;
        const along = Math.cos(face.yaw),
          away = Math.sin(face.yaw),
          depth = face.out - back;
        lay(end ? "head_0" : `front_${Math.floor(chance(k, 4) * 3)}`, {
          x: along * at + away * depth,
          y: c * high + rise - high * 0.06,
          z: -away * at + along * depth,
          yaw: face.yaw + (chance(k, 5) - 0.5) * 0.05,
          tip: (chance(k, 6) - 0.5) * 0.05,
          // Pressed into each other, so no gap goes right through.
          scale: [(span / (end ? 0.345 : 0.545)) * 1.1, (high / 0.17) * (1.16 + chance(k, 7) * 0.08), 1],
          from: -face.across / 2 + bagRules.corner - at,
          to: face.across / 2 - bagRules.corner - at,
          tint: shaded(broken ? dusty : clean, damp * (0.84 + chance(k, 8) * 0.2)),
          cloth: chance(k, 11),
        });
      });
    });
  }

  // The bags on top, each a little off true.
  const lines = Math.max(1, Math.round(thick / 0.38)),
    count = Math.max(1, Math.round(long / 0.54)),
    each = long / count,
    wide = thick / lines;
  for (let line = 0; line < lines; line++)
    for (let i = 0; i < count; i++) {
      const k = 5000 + line * 60 + i;
      // Where one is gone, the sand of its neighbours has run in.
      const gone = broken && chance(k, 1) < 0.35,
        burst = broken && !gone && chance(k, 2) < 0.45,
        along = -long / 2 + (i + 0.5) * each,
        across = -thick / 2 + (line + 0.5) * wide,
        yaw = (chance(k, 3) - 0.5) * (broken ? 0.7 : 0.18),
        size = burst ? 1 : 0.95 + chance(k, 4) * 0.06;
      const at = { x: alongX ? along : across, z: alongX ? across : -along };
      if (gone) {
        lay("sand", {
          ...at,
          y: body - 0.05,
          yaw: chance(k, 10) * 6,
          scale: [each * 0.9, 0.5 + chance(k, 4) * 0.4, each * 0.9],
          tint: shaded(spilled, 0.85 + chance(k, 9) * 0.15),
          cloth: 0,
        });
        continue;
      }
      lay(burst ? "burst_0" : `top_${Math.floor(chance(k, 5) * 3)}`, {
        ...at,
        y: Math.max(0, h - (burst ? 0.16 : 0.215) - (broken ? 0.03 : 0) - chance(k, 6) * 0.02),
        yaw: way + yaw,
        tip: (chance(k, 7) - 0.5) * 0.07,
        roll: (chance(k, 8) - 0.5) * (broken ? 0.3 : 0.1),
        scale: [(each / 0.555) * 1.1 * size, size, (wide / 0.345) * 1.06 * size],
        tint: shaded(broken ? dusty : clean, 0.88 + chance(k, 9) * 0.2),
        cloth: chance(k, 12),
      });
    }
  // What came down lies at its foot, low enough to be no cover, with the sand it held.
  if (broken)
    for (const side of [-1, 1])
      for (let i = 0; i < Math.max(1, Math.round(long / 1.3)); i++) {
        const k = 9000 + side * 40 + i,
          along = (chance(k, 1) - 0.5) * (long - 0.4),
          across = side * (thick / 2 + 0.1 + chance(k, 2) * 0.12);
        const at = { x: alongX ? along : across, z: alongX ? across : along };
        lay("sand", {
          ...at,
          y: -0.02,
          yaw: chance(k, 3) * 6,
          scale: [0.95, 0.7, 0.75],
          tint: shaded(spilled, 0.8 + chance(k, 4) * 0.2),
          cloth: 0,
        });
        lay(`burst_${i % 2}`, {
          x: at.x + (chance(k, 5) - 0.5) * 0.3,
          y: -0.02,
          z: at.z + (chance(k, 6) - 0.5) * 0.16,
          yaw: way + (chance(k, 7) - 0.5) * 2,
          roll: side * 0.12,
          scale: [1, 0.85, 1],
          tint: shaded(dusty, 0.8 + chance(k, 8) * 0.2),
          cloth: chance(k, 12),
        });
      }
  return out;
}
