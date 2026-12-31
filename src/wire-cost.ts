// What the enemy's wire costs a bot looking for his way: he goes some way round
// for a gap, whoever or whatever cut it, and pushes through where there is none.
import type { Vec } from "./engine/vec";
import { dist, type MapDefinition } from "./map";

/** A metre through wire costs as much as this many more. Three metres of it: half a second's walk made two, and a quarter of his health. */
export const wireWeight = 5;

interface Standing {
  columns: number;
  rows: number;
  // A bit for each side whose wire stands on that metre.
  cells: Uint8Array;
  sides: number;
}
const bit = { blue: 1, red: 2 } as const;
const known = new WeakMap<object, { belts: MapDefinition["wireBelts"]; revision: number; cut: number; standing: Standing }>();

function standing(map: MapDefinition): Standing | undefined {
  const { wireBelts, destruction } = map;
  if (!wireBelts?.length || !destruction) return;
  const old = known.get(destruction);
  if (old && old.belts === wireBelts && old.revision === destruction.revision) return old.standing;
  // Most changes to the ground cut no wire.
  let cut = 0;
  for (const _ in destruction.wire) cut++;
  if (old && old.belts === wireBelts && old.cut === cut) {
    old.revision = destruction.revision;
    return old.standing;
  }
  const { width: columns, depth: rows } = map,
    s = old?.standing ?? { columns, rows, cells: new Uint8Array(columns * rows), sides: 0 };
  s.cells.fill(0);
  s.sides = 0;
  for (const b of wireBelts) {
    if (destruction.wire?.[b.id]) continue;
    s.sides |= bit[b.team];
    for (let z = Math.max(0, Math.floor(b.z - b.d / 2 + rows / 2)); z < Math.min(rows, b.z + b.d / 2 + rows / 2); z++)
      for (let x = Math.max(0, Math.floor(b.x - b.w / 2 + columns / 2)); x < Math.min(columns, b.x + b.w / 2 + columns / 2); x++)
        s.cells[z * columns + x] |= bit[b.team];
  }
  known.set(destruction, { belts: wireBelts, revision: destruction.revision, cut, standing: s });
  return s;
}

/** Metres of the straight way from a to b that lie in wire laid against this side. */
function wired({ columns, rows, cells }: Standing, theirs: number, a: Vec, b: Vec) {
  const length = dist(a, b),
    steps = Math.max(1, Math.ceil(length));
  let hits = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps,
      x = Math.floor(a.x + (b.x - a.x) * t + columns / 2),
      z = Math.floor(a.z + (b.z - a.z) * t + rows / 2);
    if (x >= 0 && z >= 0 && x < columns && z < rows && cells[z * columns + x] & theirs) hits++;
  }
  return (hits * length) / steps;
}

/** A way's extra cost, and whether a straight line is worth looking round. */
export type WayCost = ((a: Vec, b: Vec) => number) & { bars?: (a: Vec, b: Vec) => boolean };

/** Adds the enemy's wire to what a side's ways cost; `rest` unchanged where none stands. */
export function withWire(map: MapDefinition, team: "blue" | "red", rest?: (a: Vec, b: Vec) => number): WayCost | undefined {
  const s = standing(map),
    theirs = bit[team === "blue" ? "red" : "blue"];
  if (!s || !(s.sides & theirs)) return rest;
  const cost: WayCost = (a, b) => wired(s, theirs, a, b) * wireWeight + (rest ? rest(a, b) : 0);
  // Once in it he goes straight on.
  cost.bars = (a, b) => !inIt(s, theirs, a) && wired(s, theirs, a, b) > 0.5;
  return cost;
}
function inIt({ columns, rows, cells }: Standing, theirs: number, a: Vec) {
  const x = Math.floor(a.x + columns / 2),
    z = Math.floor(a.z + rows / 2);
  return x >= 0 && z >= 0 && x < columns && z < rows && (cells[z * columns + x] & theirs) !== 0;
}
