// What holds a trench's earth back, made in Blender (art/trench.py): boards on
// stakes, iron sheets, hurdles, bags and poured slabs, in the place of the
// plain boxes (revetment-damage.ts, buildDestructible), which show when no model came.
//
// The rules' own panel is the lowest 45 cm of the wall and stays what it is.
// These go up the whole bank, laid on its slope, so they are looks only: a
// round still meets the earth behind them. A panel is seen from the trench, so
// it has no back; what hangs loose or lies about is whole.
//
// A panel's own axes: x along it, y up from the trench floor, z towards the floor.
import { clothShift } from "./bag-walls";
import { scatterHash } from "./ground-scatter";
import { emptyProp, layPart, linear, type PropMesh, shaded, turned } from "./prop-build";
import type { PropPart } from "./prop-parts";
import type { RevetmentStyle } from "./trench-dressing";

export const trenchModel = "trench";
export type TrenchSurface = "wood" | "bags" | Exclude<RevetmentStyle, "timber" | "sandbag">;
export type TrenchPieces = Partial<Record<TrenchSurface, PropMesh>>;
type Parts = ReadonlyMap<string, PropPart>;

export const trenchWallRules = {
  /** How high the boards go where the bank is high enough, and the least worth lining. */
  top: 1.9,
  least: 0.4,
  /** The bank rounds off this far under its crest: boards stop there. */
  shoulder: 0.32,
  /** Below this the earth lies against the wall's foot. */
  toe: 0.3,
  /** The most a bank worth lining goes back in a tenth of a metre of its height. */
  steep: 0.1,
  /** A course of boards, and of bags. */
  board: 0.19,
  bag: 0.185,
  /** How far in front of the earth the back of a board stands: the ground is drawn a little rougher than it is reckoned. */
  proud: 0.045,
};

export interface TrenchPanel {
  style: RevetmentStyle;
  /** Along the wall, in metres. */
  long: number;
  seed: number;
  /** Which way the trench floor lies from the panel: +1 to +x, -1 to -x. */
  floorSide: 1 | -1;
  /** How far the earth stands behind the panel's foot, at each tenth of a metre up; as far as there is steep earth. */
  bank: readonly number[];
  /** No panel stands next to it at its far end, so it has a stake there too. */
  last: boolean;
}

const timber = linear("#a8916b"),
  stake = linear("#8f7a5c"),
  torn = linear("#c0a87c"),
  iron = [1, 1, 1],
  hessian = linear("#b3a684"),
  spilled = linear("#bfae85"),
  earth = linear("#6a5942"),
  poured = [1, 1, 1];

/** How far the earth stands behind a panel's foot at each tenth of a metre up, as far as it is steep. */
export function bankBehind(height: (behind: number) => number, rules = trenchWallRules) {
  const at: number[] = [],
    step = 0.02;
  let behind = -0.3,
    y = height(behind);
  const crest = Math.max(...Array.from({ length: 12 }, (_, i) => height(i * 0.12))),
    end = Math.min(rules.top, crest - rules.shoulder);
  for (let up = 0; up <= end + 1e-6; up += 0.1) {
    while (y < up && behind < 1.4) y = height((behind += step));
    if (behind >= 1.4) break;
    // The earth stops being steep: the crest, or the edge of what a shell dug out behind.
    if (at.length > 3 && behind - at.at(-1)! > rules.steep) break;
    at.push(behind);
  }
  return at;
}

export function trenchWallMeshes(parts: Parts, bags: Parts, panel: TrenchPanel, stage: 0 | 1 | 2): TrenchPieces {
  const out: TrenchPieces = {},
    { style, long, seed, bank } = panel,
    chance = (k: number, salt = 0) => scatterHash(seed, k, salt, 23),
    pick = (k: number, among: number) => Math.floor(chance(k, 77) * among),
    onto = (surface: TrenchSurface) => (out[surface] ??= emptyProp()),
    top = (bank.length - 1) / 10,
    // One plane for the whole panel, leaning with the bank and nowhere behind it,
    // but for the foot: there the earth runs out into the trench and lies against the wall.
    toe = Math.min(trenchWallRules.toe, top / 2),
    behind = (y: number) => bank[Math.round(y * 10)],
    slope = (behind(top) - behind(toe)) / (top - toe),
    lean = -Math.atan(slope),
    foot = trenchWallRules.proud - Math.min(...bank.map((v, i) => (i < toe * 10 ? Infinity : v - (i / 10) * slope))),
    front = (y: number) => foot - y * slope,
    // A whole wall lies on the earth, which casts the shadow for both.
    fine = stage === 0,
    wood = (group: string, how: Parameters<typeof layPart>[2]) => layPart(onto("wood"), parts.get(group), { fine, ...how });

  const boards = (from: number, to: number) => {
    const count = Math.max(1, Math.round((to - from) / trenchWallRules.board)),
      high = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const low = from + i * high,
        k = Math.round(low * 100);
      wood(`plank_${pick(k, 4)}`, {
        at: [(chance(k, 1) - 0.5) * 0.02, low, front(low) + (chance(k, 2) - 0.5) * 0.012],
        turn: turned(0, (chance(k, 3) - 0.5) * 0.02, lean),
        scale: [long * 1.01, (high * 0.985) / 0.2, 1],
        tint: shaded(timber, (0.8 + chance(k, 4) * 0.34) * damp(low)),
        shift: [pick(k + 5, 5) * 0.2, chance(k, 5)],
      });
    }
  };
  // Wet earth and splashes have darkened the foot of the wall.
  const damp = (y: number) => 0.72 + 0.28 * Math.min(1, y / 0.5);
  const post = (x: number, k: number, high = Math.min(2, top + 0.14), out = 0) =>
    wood(`stake_${k % 2}`, {
      at: [x, -0.02, front(0) + 0.028],
      turn: turned((chance(k, 11) - 0.5) * 0.2, (chance(k, 12) - 0.5) * 0.05, lean + out),
      scale: [1, high / 2, 1],
      tint: shaded(stake, 0.85 + chance(k, 13) * 0.3),
      shift: [chance(k, 14), chance(k, 15)],
    });
  const posts = (skip = false) => {
    post(-long / 2 + 0.05, seed & 7);
    if (panel.last && !skip) post(long / 2 - 0.05, (seed & 7) + 1);
  };
  const fallen = (group: string, k: number, across: readonly [number, number], tint = timber, size = 1) =>
    wood(group, {
      at: [(chance(k, 21) - 0.5) * long * 0.7, 0.025 + (k % 3) * 0.02, across[0] + chance(k, 22) * across[1]],
      turn: turned((chance(k, 23) - 0.5) * 1.7, (chance(k, 24) - 0.5) * 0.06, -Math.PI / 2 + (chance(k, 25) - 0.5) * 0.16),
      scale: [size, 0.9, 1],
      tint: shaded(tint, 0.8 + chance(k, 26) * 0.3),
      shift: [pick(k + 9, 5) * 0.2, chance(k, 27)],
    });
  const heap = (high: number, wide = 1, tint = earth) =>
    wood("heap", {
      at: [(chance(3, 31) - 0.5) * 0.12, 0, trenchWallRules.proud - bank[1]],
      scale: [long * wide, high, 0.7 + high * 0.35],
      tint: shaded(tint, 0.9 + chance(3, 32) * 0.2),
    });
  const splinters = (count: number) => {
    for (let i = 0; i < count; i++)
      wood("splinter", {
        at: [(chance(i, 41) - 0.5) * long, 0.012, 0.2 + chance(i, 42) * 0.45],
        turn: turned(chance(i, 43) * 6.3),
        scale: [0.6 + chance(i, 44) * 0.6, 1, 1],
        tint: torn,
      });
  };
  const course = (low: number, high: number, k: number, ragged = false) => {
    const count = Math.max(1, Math.round(long / 0.5)),
      each = long / count,
      odd = k % 2 === 1;
    // Every other course begins and ends with half a bag, and the next panel's half makes it whole.
    for (let i = odd ? -0.5 : 0; i < count; i++) {
      const n = k * 9 + Math.round(i * 2),
        x = -long / 2 + (i + 0.5) * each;
      if (ragged && chance(n, 51) < 0.4) continue;
      layPart(onto("bags"), bags.get(`front_${pick(n, 3)}`), {
        fine,
        at: [x, low - high * 0.06, front(low) + 0.09 + chance(n, 52) * 0.03],
        turn: turned((chance(n, 53) - 0.5) * 0.06, (chance(n, 54) - 0.5) * 0.05, lean * 0.6),
        scale: [(each / 0.545) * 1.08, (high / 0.17) * 1.2, 1],
        from: -long / 2 - x,
        to: long / 2 - x,
        tint: shaded(hessian, (0.82 + chance(n, 55) * 0.25) * damp(low)),
        shift: clothShift("front", chance(n, 56)),
      });
    }
  };
  const bagsAtFoot = (count: number) => {
    for (let i = 0; i < count; i++)
      layPart(onto("bags"), bags.get(`burst_${i % 2}`), {
        fine,
        at: [(chance(i, 61) - 0.5) * long * 0.7, 0.01 + i * 0.02, 0.2 + chance(i, 62) * 0.35],
        turn: turned(chance(i, 63) * 3, 0, (chance(i, 64) - 0.5) * 0.2),
        scale: [1.1, 1, 1.1],
        tint: shaded(hessian, 0.75 + chance(i, 65) * 0.2),
        shift: clothShift("burst", chance(i, 67)),
      });
    layPart(onto("bags"), bags.get("sand"), {
      fine,
      at: [0, -0.02, 0.16],
      turn: turned(chance(9, 66) * 6),
      scale: [long * 1.05, 0.9, 0.8],
      tint: spilled,
    });
  };

  if (stage === 2) {
    // Gone with the earth behind it: its wreckage lies on the floor.
    if (style === "sandbag") bagsAtFoot(3);
    else {
      if (style === "corrugated")
        layPart(onto("corrugated"), parts.get(`torn_sheet_${pick(1, 2)}`), {
          fine,
          at: [(chance(1, 71) - 0.5) * 0.2, 0.06, 0.95],
          turn: turned((chance(1, 72) - 0.5) * 1.2, 0.03, -Math.PI / 2 + 0.05),
          scale: [long * 0.95, 0.85, 1],
          tint: shaded(iron, 0.85),
        });
      else if (style === "wicker")
        layPart(onto("wicker"), parts.get(`torn_hurdle_${pick(1, 2)}`), {
          fine,
          at: [(chance(1, 71) - 0.5) * 0.2, 0.05, 0.9],
          turn: turned((chance(1, 72) - 0.5) * 1, 0.02, -Math.PI / 2 + 0.06),
          scale: [long * 0.95, 0.8, 1],
          repeat: 2,
          tint: [0.85, 0.85, 0.85],
        });
      else if (style === "concrete") lumps(4);
      else {
        fallen("board_0", 1, [0.15, 0.2]);
        fallen("split_0", 2, [0.35, 0.3]);
        fallen("split_1", 4, [0.3, 0.3], torn, 0.8);
      }
      if (style !== "concrete") fallen("stump_0", 6, [0.25, 0.2], stake);
      splinters(3);
    }
    return out;
  }

  const whole = stage === 0,
    stands = whole ? top : top * (0.36 + chance(5, 81) * 0.14);
  if (style === "sandbag") {
    const count = Math.max(2, Math.round(top / trenchWallRules.bag)),
      keep = whole ? count : Math.max(1, Math.round(stands / trenchWallRules.bag));
    for (let i = 0; i < keep; i++) course((i * top) / count, top / count, i, !whole && i === keep - 1);
    if (!whole) bagsAtFoot(2);
    return out;
  }
  if (style === "timber") {
    boards(0, stands);
    posts(!whole);
    if (whole) return out;
    // The next board up hangs from one nail, one leans on the wall, and one lies on the floor.
    const down = chance(6, 82) < 0.5 ? -1 : 1;
    wood("split_0", {
      at: [down * 0.05, stands + 0.12, front(stands) + 0.05],
      turn: turned(down > 0 ? 0 : Math.PI, 0.32 + chance(6, 83) * 0.2, down * lean),
      scale: [long * 0.92, 0.9, 1],
      tint: timber,
    });
    wood("board_1", {
      at: [-down * long * 0.2, 0.44, 0.2],
      turn: turned(0.1, down * (1.15 + chance(6, 84) * 0.2), -0.42),
      scale: [long * 0.98, 0.9, 1],
      tint: shaded(timber, 1.1),
      shift: [0.3, 0.4],
    });
    fallen("split_1", 8, [0.35, 0.25], torn);
    heap(0.9);
    splinters(3);
    return out;
  }
  if (style === "corrugated") {
    const sheets = Math.max(1, Math.round(top / 0.95)),
      high = top / sheets;
    for (let i = 0; i < (whole ? sheets : 0); i++)
      layPart(onto("corrugated"), parts.get(`sheet_${pick(i, 2)}`), {
        fine,
        // Each hangs over the one below, so rain runs off it.
        at: [0, i * high, front(i * high) + i * 0.012],
        turn: turned(0, (chance(i, 91) - 0.5) * 0.015, lean),
        scale: [long, high * 1.03, 1],
        tint: shaded(iron, 0.85 + chance(i, 92) * 0.25),
      });
    if (!whole) {
      layPart(onto("corrugated"), parts.get(`torn_sheet_${pick(1, 2)}`), {
        fine,
        at: [0, 0, front(0) + 0.05],
        turn: turned(0.04, 0.03, lean * 0.6),
        scale: [long, Math.min(1, top * 0.6), 1],
        tint: shaded(iron, 0.85),
      });
      heap(1);
      fallen("split_1", 8, [0.35, 0.25], torn);
      splinters(2);
    }
    posts(!whole);
    return out;
  }
  if (style === "wicker") {
    const high = whole ? top : top * 0.75,
      n = pick(2, 2),
      how = {
        at: [0, 0, front(0) + (whole ? 0 : 0.03)] as const,
        turn: turned(0, 0, lean * (whole ? 1 : 0.35)),
        scale: [long, high, 1] as const,
      };
    layPart(onto("wicker"), parts.get(whole ? `hurdle_${n}` : `torn_hurdle_${pick(1, 2)}`), {
      fine,
      ...how,
      // The picture is of 45 cm of wall.
      repeat: Math.round(high / 0.45),
      tint: shaded([1, 1, 1], 0.88 + chance(2, 95) * 0.24),
    });
    wood(whole ? `stakes_${n}` : `torn_stakes_${pick(1, 2)}`, { ...how, scale: [long, high * 0.97, 1.15], tint: shaded(stake, 1.05) });
    if (!whole) {
      heap(1.1);
      splinters(4);
    }
    return out;
  }
  layPart(onto("concrete"), parts.get(whole ? "slab_0" : `torn_slab_${pick(1, 2)}`), {
    fine,
    at: [0, 0, front(0) - 0.02],
    turn: turned(0, 0, lean),
    scale: [long, top + 0.05, 1],
    tint: shaded(poured, 0.95 + chance(2, 96) * 0.1),
  });
  if (!whole) {
    heap(0.8);
    lumps(3);
  }
  return out;

  function lumps(count: number) {
    for (let i = 0; i < count; i++)
      layPart(onto("concrete"), parts.get(`lump_${i % 2}`), {
        fine,
        at: [(chance(i, 97) - 0.5) * long * 0.9, 0, 0.18 + chance(i, 98) * 0.4],
        turn: turned(chance(i, 99) * 6.3),
        scale: [0.6 + chance(i, 100) * 0.8, 0.6 + chance(i, 101) * 0.6, 0.6 + chance(i, 102) * 0.8],
        tint: shaded(poured, 0.8 + chance(i, 103) * 0.2),
      });
  }
}
