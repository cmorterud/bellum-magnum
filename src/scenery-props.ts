// Crates, barrels, carts, stacked timber, logs, stumps and heaps of stone, put
// together from models made in Blender (art/props.py, and the boards of
// art/trench.py), in the place of plain cubes and cylinders. Each
// fills the box the rules know, which stays what stops a round.
//
// About the middle of the box's foot: x, y, z as the box has them.
import { scatterHash } from "./ground-scatter";
import { logsIn } from "./log-pile";
import type { Box } from "./map";
import { emptyProp, layBlock, layPart, linear, type Lay, type PropMesh, shaded, type Turn, turned } from "./prop-build";
import type { PropPart } from "./prop-parts";

export const propsModel = "props";
type Parts = ReadonlyMap<string, PropPart>;
type Thing = Pick<Box, "id" | "kind" | "w" | "d" | "farmProp">;

const deal = linear("#94805f"),
  inside = linear("#3b3226"),
  // What was in it lay packed in straw.
  straw = linear("#94804c"),
  oak = linear("#9a7d57"),
  iron = linear("#4d544c"),
  sawn = linear("#d8bd8b"),
  barks = ["#7b6750", "#6d5c47", "#85705a", "#736450"].map(linear),
  dead = linear("#5a4a38");
const half = Math.PI / 2;

/** What this box can be drawn as with these models; undefined for anything else. */
export function sceneryProp(props: Parts, boards: Parts, b: Thing, h: number, broken: boolean): PropMesh | undefined {
  const draw =
    b.farmProp === "crate"
      ? crate
      : b.farmProp === "barrels"
        ? barrels
        : b.farmProp === "timber"
          ? stack
          : b.farmProp === "cart"
            ? cart
            : b.kind === "log"
              ? felled
              : b.kind === "stump" && !b.farmProp
                ? stump
                : undefined;
  if (!draw) return undefined;
  const out = emptyProp(),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) | 0, 7);
  draw({ out, props, boards, b, h, broken, chance: (k, salt = 0) => scatterHash(seed, k, salt, 37) });
  return out;
}
interface Making {
  out: PropMesh;
  props: Parts;
  boards: Parts;
  b: Thing;
  h: number;
  broken: boolean;
  chance: (k: number, salt?: number) => number;
}

/** Boards nailed round a dark hollow, battens at the corners, and a lid. */
function crate({ out, boards, b, h, broken, chance }: Making) {
  const alongX = b.w >= b.d,
    turn = alongX ? 0 : half,
    long = Math.max(b.w, b.d),
    deep = Math.min(b.w, b.d),
    thick = 0.6,
    lid = 0.03,
    tall = h - lid,
    put = (x: number, y: number, z: number): readonly [number, number, number] => (alongX ? [x, y, z] : [z, y, -x]);
  const plank = (k: number, how: Omit<Lay, "tint"> & { tint?: readonly number[] }) =>
    layPart(out, boards.get(`plank_${Math.floor(chance(k, 1) * 4)}`), {
      fine: true,
      shift: [Math.floor(chance(k, 3) * 5) * 0.2, chance(k, 2)],
      ...how,
      tint: shaded(how.tint ?? deal, (broken ? 0.8 : 0.9) + chance(k, 4) * 0.24),
    });
  layBlock(out, b.w / 2 - 0.03, b.d / 2 - 0.03, broken ? tall * 0.62 : tall - 0.01, inside, broken ? straw : inside);
  const rows = Math.max(2, Math.round(tall / 0.2)),
    high = tall / rows;
  for (let side = 0; side < 4; side++) {
    const wide = side % 2 ? deep : long,
      face = (side % 2 ? long : deep) / 2 - 0.022,
      yaw = (side * Math.PI) / 2,
      sx = Math.sin(yaw),
      cx = Math.cos(yaw);
    for (let i = 0; i < rows; i++) {
      const k = side * 20 + i;
      if (broken && chance(k, 5) < (i === rows - 1 ? 0.5 : 0.18)) continue;
      const loose = broken && chance(k, 6) < 0.25 ? (chance(k, 7) - 0.5) * 0.5 : 0;
      plank(k, {
        at: put(sx * face, i * high, cx * face),
        turn: turned(turn + yaw, (chance(k, 8) - 0.5) * 0.012 + loose),
        scale: [wide * 0.995, (high * 0.965) / 0.2, thick],
      });
    }
    // Battens on the two long sides hold the boards.
    if (side % 2 === 0)
      for (const end of [-1, 1])
        plank(side * 20 + 14 + end, {
          at: put(cx * (end * (long / 2 - 0.09) + 0.055), 0.005, cx * (face + 0.018)),
          turn: turned(turn + yaw, half),
          scale: [tall * 1.99, 0.55, 0.62],
          from: 0,
          to: tall - 0.01,
          tint: shaded(deal, 0.82),
        });
  }
  const boardsOver = Math.max(2, Math.round(deep / 0.2)),
    wide = (deep + 0.03) / boardsOver;
  for (let i = 0; i < boardsOver; i++) {
    const k = 90 + i;
    if (broken && chance(k, 5) < 0.55) continue;
    plank(k, {
      at: put(0, tall - 0.004 + chance(k, 9) * 0.006, (deep + 0.03) / 2 - i * wide),
      turn: turned(turn + (broken ? (chance(k, 6) - 0.5) * 0.4 : (chance(k, 6) - 0.5) * 0.015), 0, -half),
      scale: [long + 0.04, (wide * 0.97) / 0.2, 0.85],
    });
  }
}

/** A cart of boards on spoked wheels, two or four by its length, its shafts let down at one end; or half shot up, down on one side. */
function cart({ out, props, boards, b, h, broken, chance }: Making) {
  const alongX = b.w >= b.d,
    turn = alongX ? 0 : half,
    long = Math.max(b.w, b.d),
    wide = Math.min(b.w, b.d),
    across = Math.min(0.95, h * 0.72),
    bed = across * 0.62,
    body = long * (long > 4 ? 0.96 : 0.74),
    inner = wide - 0.3,
    // It has room for its shafts at one end only.
    aft = (long - body) / 2,
    put = (x: number, y: number, z: number): readonly [number, number, number] => (alongX ? [x, y, z] : [z, y, -x]);
  const plank = (k: number, how: Omit<Lay, "tint">) =>
    layPart(out, boards.get(`plank_${Math.floor(chance(k, 1) * 4)}`), {
      shift: [Math.floor(chance(k, 3) * 5) * 0.2, chance(k, 2)],
      ...how,
      tint: shaded(oak, (broken ? 0.68 : 0.8) + chance(k, 4) * 0.26),
    });
  // The bed is a dark box, which casts for the boards nailed round it.
  const box = emptyProp();
  layBlock(box, alongX ? body / 2 - 0.03 : inner / 2 - 0.03, alongX ? inner / 2 - 0.03 : body / 2 - 0.03, 0.12, inside, shaded(oak, 0.62));
  const first = out.positions.length / 3,
    [bx, , bz] = put(aft, 0, 0);
  for (let i = 0; i < box.positions.length; i += 3)
    out.positions.push(box.positions[i] + bx, box.positions[i + 1] + bed, box.positions[i + 2] + bz);
  out.normals.push(...box.normals);
  out.uvs.push(...box.uvs);
  out.colors.push(...box.colors);
  out.indices.push(...box.indices.map((i) => i + first));
  out.far.push(...box.far.map((i) => i + first));
  const rows = Math.max(1, Math.round((h - bed) / 0.24)),
    high = (h - bed) / rows;
  for (let side = 0; side < 4; side++) {
    const ends = side % 2 === 1,
      reach = ends ? inner : body,
      face = (ends ? body : inner) / 2 - 0.02,
      yaw = (side * Math.PI) / 2;
    for (let i = 0; i < rows; i++) {
      const k = side * 10 + i;
      if (broken && i > 0 && chance(k, 5) < 0.45) continue;
      for (const back of [0, Math.PI])
        plank(k, {
          at: put(aft + Math.sin(yaw) * face, bed + i * high, Math.cos(yaw) * face),
          turn: turned(turn + yaw + back, broken ? (chance(k, 6) - 0.5) * 0.12 : (chance(k, 6) - 0.5) * 0.012),
          scale: [reach * 0.995, (high * 0.96) / 0.2, 1],
          fine: i === 0,
        });
    }
    // Stakes hold the side boards.
    if (!ends)
      for (const at of long > 4 ? [-0.46, -0.16, 0.16, 0.46] : [-0.44, 0.44])
        plank(side * 10 + 7, {
          at: put(aft + at * body + Math.cos(yaw) * 0.05, bed - 0.06, Math.cos(yaw) * (face + 0.03)),
          turn: turned(turn + yaw, half),
          scale: [(h - bed + 0.06) * 2, 0.5, 1.1],
          from: 0,
          to: h - bed + 0.04,
          fine: true,
        });
  }
  for (const axle of long > 4 ? [-0.32, 0.32] : [0.02]) {
    const x = aft + axle * body;
    plank(60, { at: put(x, across / 2 - 0.05, 0), turn: turned(turn + half), scale: [wide - 0.16, 0.5, 3], fine: true });
    for (const side of [-1, 1]) {
      const how = {
        at: put(x, across / 2, side * (wide / 2 - 0.07)),
        turn: turned(turn, 0, broken && side > 0 ? 0.22 : 0),
        scale: [across, across, 0.1] as const,
      };
      layPart(out, props.get("wheel"), { ...how, tint: shaded(oak, 0.62), shift: [0, chance(side + 2, 9)] });
      layPart(out, props.get("wheelhub"), { ...how, tint: iron, fine: true });
    }
  }
  if (long > 4) return;
  // The shafts lie with their ends on the ground.
  const reach = long / 2 + (aft - body / 2) + 0.35,
    drop = Math.atan2(bed, reach);
  for (const side of [-1, 1])
    plank(70 + side, {
      at: put(-long / 2 + reach / 2, bed / 2, side * (inner / 2 - 0.08)),
      turn: turned(turn, drop),
      scale: [Math.hypot(reach, bed), 0.42, 2.4],
    });
}

/** Three barrels standing together; half shot up, one has gone over. */
function barrels({ out, props, b, h, broken, chance }: Making) {
  const across = Math.min(b.w * 0.4, b.d * 0.54, h * 0.72) * 1.04,
    tall = h * 0.95;
  [
    [-b.w * 0.23, -b.d * 0.18],
    [b.w * 0.23, -b.d * 0.18],
    [0, b.d * 0.2],
  ].forEach(([x, z], i) => {
    const over = broken && i === 2,
      how = {
        at: (over ? [x - tall / 2, across * 0.49, z] : [x, 0, z]) as [number, number, number],
        turn: over ? turned(0.2, -half) : turned(chance(i, 1) * 6.3, (chance(i, 2) - 0.5) * 0.03),
        scale: [across, tall, across] as const,
      },
      shade = 0.85 + chance(i, 3) * 0.25;
    layPart(out, props.get("barrel"), { ...how, tint: shaded(oak, shade), shift: [0, chance(i, 4)] });
    layPart(out, props.get("hoops"), { ...how, tint: iron, fine: true });
    layPart(out, props.get("barrelhead"), { ...how, tint: shaded(sawn, shade * 0.8), fine: true });
  });
}

/** One log lying along `turn` about its middle, bark and sawn ends. */
function layLog({ out, props, broken, chance }: Making, k: number, plain: boolean, at: Lay["at"], turn: Turn, long: number, thick: number) {
  const kind = Math.floor(chance(k, 11) * 3),
    how = { at, turn, scale: [long, thick, thick] as const },
    bark = barks[Math.floor(chance(k, 13) * barks.length)],
    shade = (broken ? 0.75 : 0.9) + chance(k, 12) * 0.22;
  layPart(out, props.get(`log_${kind}`), {
    ...how,
    tint: shaded(bark, shade),
    shift: [0, chance(k, 14)],
  });
  layPart(out, props.get(`logcut_${kind}`), { ...how, tint: shaded(sawn, shade * 0.9), fine: true });
  if (plain) return;
  // Where its branches were lopped off, on the upper half.
  for (let i = 0; i < Math.round(long / 1.7); i++) {
    const along = ((i + 0.25 + chance(k, 40 + i) * 0.5) / Math.round(long / 1.7) - 0.5) * long,
      lean = (i % 2 ? 1 : -1) * (0.35 + chance(k, 50 + i) * 0.8),
      girth = thick * (0.2 + chance(k, 60 + i) * 0.14),
      deep = thick * 0.4,
      m = turn,
      // Off the log's own axis, in the log's own turn.
      up = [Math.cos(lean), Math.sin(lean)];
    const spot = [along, up[0] * deep, up[1] * deep],
      stub = {
        at: [0, 3, 6].map((r, a) => at[a] + m[r] * spot[0] + m[r + 1] * spot[1] + m[r + 2] * spot[2]) as [number, number, number],
        turn: times(m, turned(0, (chance(k, 70 + i) - 0.5) * 0.7, lean)),
        scale: [girth, thick * 0.12 + 0.1 + chance(k, 80 + i) * 0.12, girth] as const,
        fine: true,
      };
    layPart(out, props.get("stub"), { ...stub, tint: shaded(bark, shade * 0.95) });
    layPart(out, props.get("stubcut"), { ...stub, tint: shaded(sawn, shade * 0.85) });
  }
}
/** One turn after another. */
const times = (a: Turn, b: Turn) =>
  [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6])) as unknown as Turn;

/** Pit props or sleepers, stacked and held by stakes, or three rows in a heap. */
function stack(making: Making) {
  const { out, boards, b, h, chance } = making;
  if (b.d > b.w * 2) {
    const rows = Math.max(2, Math.round(h / 0.46)),
      cols = Math.max(2, Math.round(b.w / 0.5)),
      thick = h / rows;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const k = row * 9 + col;
        layLog(
          making,
          k,
          true,
          [((col + 0.5) / cols - 0.5) * b.w, (row + 0.5) * thick, (chance(k, 15) - 0.5) * 0.24],
          turned(half * (chance(k, 16) < 0.5 ? -1 : 1), 0, chance(k, 17) * 6),
          b.d - 0.3,
          Math.min(thick, b.w / cols) * 1.05,
        );
      }
    for (const z of [-0.32, 0.32])
      for (const side of [-1, 1])
        layPart(out, boards.get(`stake_${side > 0 ? 0 : 1}`), {
          at: [side * (b.w / 2 + 0.03), 0, z * b.d],
          turn: turned(side * half),
          scale: [1.2, (h * 1.06) / 2, 1.2],
          tint: barks[1],
        });
    return;
  }
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3 - row; col++) {
      const k = row * 4 + col;
      layLog(
        making,
        k,
        true,
        [(chance(k, 15) - 0.5) * 0.16, h * (0.17 + row * 0.29), (col - (2 - row) / 2) * b.d * 0.31],
        turned(chance(k, 16) < 0.5 ? 0 : Math.PI, 0, chance(k, 17) * 6),
        b.w * (0.94 + chance(k, 18) * 0.06),
        h * 0.33,
      );
    }
}

/** Trees felled and trimmed; posts and beams of a roof are the same wood, plainer. */
function felled(making: Making) {
  const { b, h, chance } = making;
  if (h > 1.5 * Math.max(b.w, b.d)) {
    layLog(making, 0, true, [0, h / 2, 0], turned(chance(0, 21) * 6, half), h, Math.max(b.w, b.d) * 1.04);
    return;
  }
  const alongX = b.w > b.d,
    long = Math.max(b.w, b.d),
    { logs } = logsIn(b, h);
  logs.forEach((log, i) => {
    const thick = log.dia * (0.9 + chance(i, 22) * 0.18),
      length = long * (logs.length > 1 ? 0.88 + chance(i, 23) * 0.12 : 1),
      along = (chance(i, 24) - 0.5) * (long - length),
      y = Math.max(thick * 0.46, log.y - (log.dia - thick) / 2),
      way = chance(i, 25) < 0.5 ? 0 : Math.PI;
    layLog(
      making,
      i,
      logs.length > 4 || thick < 0.3,
      alongX ? [along, y, log.c] : [log.c, y, along],
      turned((alongX ? 0 : half) + way, 0, logs.length > 4 ? chance(i, 26) * 6 : (chance(i, 26) - 0.5) * 0.8),
      length,
      thick,
    );
  });
}

function stump({ out, props, b, h, broken, chance }: Making) {
  const kind = broken || chance(0, 31) < 0.4 ? 1 : 0,
    how = { at: [0, 0, 0] as const, turn: turned(chance(0, 32) * 6.3), scale: [b.w * 1.4, h, b.d * 1.4] as const };
  layPart(out, props.get(`stump_${kind}`), { ...how, tint: broken ? dead : barks[Math.floor(chance(0, 33) * barks.length)] });
  layPart(out, props.get(`stumpcut_${kind}`), { ...how, tint: shaded(sawn, broken ? 0.7 : 0.95), fine: true });
}

/** A heap of broken masonry on a bed of grit. */
export function stoneHeap(props: Parts, b: Pick<Box, "id" | "w" | "d">, h: number, tint: string): PropMesh {
  const out = emptyProp(),
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) | 0, 11),
    chance = (k: number, salt: number) => scatterHash(seed, k, salt, 41),
    colour = linear(tint);
  layPart(out, props.get("mound"), {
    at: [0, 0, 0],
    turn: turned(0),
    scale: [b.w * 0.98, h * 0.6, b.d * 0.98],
    tint: shaded(colour, 0.72),
  });
  const count = Math.max(7, Math.min(16, Math.round(b.w * b.d * 6)));
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + chance(i, 1),
      r = Math.sqrt((i + 0.3) / count),
      // The large ones low down and out, the last few on top.
      size = (0.2 + 0.2 * r + chance(i, 2) * 0.12) * Math.min(1, Math.max(0.6, h / 0.5)),
      bed = h * 0.56 * Math.max(0, 1 - r * r);
    layPart(out, props.get(`stone_${Math.floor(chance(i, 3) * 4)}`), {
      at: [Math.cos(a) * r * (b.w / 2 - size * 0.45), Math.max(-0.05, bed - size * 0.22), Math.sin(a) * r * (b.d / 2 - size * 0.45)],
      turn: turned(chance(i, 4) * 6.3, (chance(i, 5) - 0.5) * 0.7, (chance(i, 6) - 0.5) * 0.7),
      scale: [size * 1.25, Math.min(size * (0.6 + chance(i, 7) * 0.35), h - bed + size * 0.2), size],
      tint: shaded(colour, 0.85 + chance(i, 8) * 0.3),
      fine: r < 0.6,
    });
  }
  return out;
}
