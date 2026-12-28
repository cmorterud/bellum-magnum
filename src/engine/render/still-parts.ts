import * as pc from "playcanvas";

// A cell of scenery is 32 m wide and the nearest cascade 50 m, so most of a
// street's houses went into it whole though only a corner of them reached in:
// on Mons a third of the triangles nearest the player (2026-12-28). Put in the
// order of where they stand, those out of reach can be left out.

export type StillPart = { count: number; box: pc.BoundingBox };

export const stillPartRules = {
  // Metres. At half of this hardly any more stay out, in twice as many stretches.
  cell: 8,
  // Triangle corners: a shape with fewer is not worth taking apart.
  least: 1500,
};

type Heap = { count: number; at: number; low: number[]; high: number[] };

/**
 * Sorts `count` triangle corners from `from` on by the square of ground each triangle stands on, row after row so
 * that neighbours mostly stay together, and says what each square has. The triangles themselves stay as they are.
 */
export function sortByPlace(
  corners: Float32Array,
  triangles: Uint32Array,
  from: number,
  count: number,
  cell = stillPartRules.cell,
): StillPart[] {
  const heaps = new Map<number, Heap>(),
    own: Heap[] = [];
  let last = NaN,
    heap!: Heap;
  for (let i = from; i < from + count; i += 3) {
    let x = 0,
      z = 0;
    for (let c = 0; c < 3; c++) {
      const v = triangles[i + c] * 3;
      x += corners[v];
      z += corners[v + 2];
    }
    // No map is near 32,768 squares across.
    const key = Math.floor(x / 3 / cell) * 65536 + Math.floor(z / 3 / cell);
    // Triangles of one piece follow each other.
    if (key !== last) {
      const have = heaps.get(key);
      heap = have ?? { count: 0, at: 0, low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] };
      if (!have) heaps.set(key, heap);
      last = key;
    }
    own.push(heap);
    heap.count += 3;
    const { low, high } = heap;
    for (let c = 0; c < 3; c++) {
      const v = triangles[i + c] * 3;
      for (let a = 0; a < 3; a++) {
        const p = corners[v + a];
        if (p < low[a]) low[a] = p;
        if (p > high[a]) high[a] = p;
      }
    }
  }
  const order = [...heaps].sort((a, b) => a[0] - b[0]).map(([, heap]) => heap);
  let at = from;
  for (const heap of order) {
    heap.at = at;
    at += heap.count;
  }
  const before = triangles.slice(from, from + count);
  own.forEach((heap, t) => {
    for (let c = 0; c < 3; c++) triangles[heap.at++] = before[t * 3 + c];
  });
  return order.map(({ count, low, high }) => {
    const box = new pc.BoundingBox();
    box.setMinMax(new pc.Vec3(low), new pc.Vec3(high));
    return { count, box };
  });
}
