import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { BoxGrid } from "./box-grid";
import type { Box } from "./map";

const boxes = battlefields.find((m) => m.id === "village")!.boxes;
// Each cell's boxes in order, by the cell's own position: a grid made afresh may be smaller.
function said(grid: BoxGrid) {
  const out = new Map<string, (string | undefined)[]>();
  grid.places.forEach((places, at) => {
    if (places)
      out.set(
        `${grid.c0 + (at % grid.columns)},${grid.r0 + Math.floor(at / grid.columns)}`,
        places.map((k) => grid.boxes[k]?.id),
      );
  });
  return JSON.stringify([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

it.each([
  [4, 0.75],
  [8, 0],
])("a %s m grid says what one made afresh says, after boxes go, come and move", (size, reach) => {
  let list = boxes.map((b) => ({ ...b })) as Box[],
    grid = new BoxGrid(list, size, reach),
    kept = 0,
    seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    any = () => list[Math.floor(random() * list.length)];
  for (let shell = 1; shell <= 30; shell++) {
    const lost = new Set(Array.from({ length: 4 }, any));
    list = list.filter((b) => !lost.has(b));
    for (let i = 0; i < 3; i++) {
      const { x, z } = any();
      list.push({ id: `heap-${shell}-${i}`, kind: "rubble", x, z, w: 2, d: 1.5, h: 0.4 } as Box);
    }
    any().x += 3;
    expect(grid.holds(list)).toBe(false);
    if (grid.refresh(list)) kept++;
    else grid = new BoxGrid(list, size, reach);
    expect(grid.holds(list)).toBe(true);
    expect(said(grid) === said(new BoxGrid(list, size, reach))).toBe(true);
  }
  expect(kept).toBeGreaterThan(25);
});

it("leaves a list a caller is going through as it was", () => {
  const grid = new BoxGrid(boxes, 4),
    at = grid.places.findIndex((places) => (places?.length ?? 0) > 3),
    list = grid.places[at]!,
    before = [...list],
    lost = grid.boxes[list[1]];
  expect(grid.refresh(boxes.filter((b) => b !== lost))).toBe(true);
  expect(list).toEqual(before);
  expect(grid.places[at]).toEqual(before.filter((_, i) => i !== 1));
});

it("asks to be made again for a box outside its cells, or once many places are empty", () => {
  const far = { kind: "rubble", x: 5000, z: 0, w: 1, d: 1, h: 1 } as Box;
  expect(new BoxGrid(boxes, 4).refresh([...boxes, far])).toBe(false);
  expect(new BoxGrid(boxes, 4).refresh(boxes.slice(0, boxes.length >> 1))).toBe(false);
});
