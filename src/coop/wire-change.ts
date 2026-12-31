// A change to the ground and what stands on it, as a room sends it: a crater's cells packed small.
import type { DestructionChange } from "../destruction";

// A shell's crater lists every ground cell it dug, as {"key":"-46,-201","depth":1.7496885576105425}:
// 93% of a round's destruction bytes (4.7 MB of history after 200 s of
// Spring Offensive). On the wire the cells go as runs along z:
// [x, z, count, depth, step, step, ..., x, z, count, ...] in the original
// order, the first depth in millimetres and each later one as its difference
// from the last. Ground slopes gently, so the differences are short, repeat
// often and pack well: every player's copy of a shell's crater is packed
// apart, and those were the slowest ticks a room had. A key that isn't two
// whole numbers keeps the old form.
export type WireChange = DestructionChange & { cells?: number[] };
const millimetres = 1e3;
export function wireChange(change: DestructionChange): WireChange {
  if (change.mine) return { ...change, terrain: [] };
  if (!change.terrain.length) return change;
  const cells: number[] = [];
  let rowX = NaN,
    nextZ = NaN,
    countAt = -1,
    last = 0;
  for (const { key, depth } of change.terrain) {
    const comma = key.indexOf(","),
      x = Number(key.slice(0, comma)),
      z = Number(key.slice(comma + 1));
    if (comma < 0 || !Number.isSafeInteger(x) || !Number.isSafeInteger(z) || !Number.isFinite(depth)) return change;
    if (x !== rowX || z !== nextZ) {
      rowX = x;
      cells.push(x, z, 0);
      countAt = cells.length - 1;
      last = 0;
    }
    const dug = Math.round(depth * millimetres) || 0;
    cells.push(dug - last);
    last = dug;
    cells[countAt]++;
    nextZ = z + 1;
  }
  return { ...change, terrain: [], cells };
}
export function readChange(change: WireChange): DestructionChange {
  const { cells, ...rest } = change;
  if (!cells) return change;
  const terrain: DestructionChange["terrain"] = [];
  for (let i = 0; i < cells.length; ) {
    const x = cells[i++],
      z = cells[i++],
      count = cells[i++];
    let dug = 0;
    for (let n = 0; n < count; n++) terrain.push({ key: `${x},${z + n}`, depth: (dug += cells[i++]) / millimetres });
  }
  return { ...rest, terrain };
}
