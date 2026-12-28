import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { coverCellSize, CoverLookup } from "./cover-lookup";
import type { Box, MapDefinition } from "./map";

const village = battlefields.find((m) => m.id === "village")!;
const cell = (at: number) => Math.floor(at / coverCellSize);

it("answers as a lookup made afresh does, after boxes go, come, sink, shrink and move", () => {
  const map = { ...village, boxes: village.boxes.map((b) => ({ ...b })) } as MapDefinition,
    lookup = new CoverLookup(map, 0),
    points = map.boxes.filter((_, i) => i % 9 === 0).map(({ x, z }) => ({ x, z }));
  // What a walk check reads near each point.
  const said = (l: CoverLookup) =>
    JSON.stringify(
      points.map(({ x, z }) => [
        l.boxesAt(cell(x), cell(z))?.map((b) => b.id),
        l.places(cell(x), cell(z))?.map((k) => [l.boxes[k]?.id, l.x[k], l.z[k], l.halfW[k], l.halfD[k], l.base[k], l.top[k], l.flags[k]]),
      ]),
    );
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    any = () => map.boxes[Math.floor(random() * map.boxes.length)];
  for (let shell = 1; shell <= 20; shell++) {
    const lost = new Set(Array.from({ length: 4 }, any));
    map.boxes = map.boxes.filter((b) => !lost.has(b));
    const { x, z, baseY } = any();
    map.boxes.push({ id: `heap-${shell}`, kind: "rubble", x, z, w: 2, d: 1.5, h: 0.4, baseY } as Box);
    any().h *= 0.6;
    const sunk = any();
    sunk.baseY = (sunk.baseY ?? 0) - 0.3;
    any().x += 0.2;
    lookup.update(map, shell);
    expect(said(lookup) === said(new CoverLookup(map, shell))).toBe(true);
  }
});

it("sees a box moved in place once it is told", () => {
  const map = { ...village, boxes: village.boxes.map((b) => ({ ...b })) } as MapDefinition,
    lookup = new CoverLookup(map, 0),
    [box] = map.boxes,
    place = lookup.places(cell(box.x), cell(box.z))![0];
  const moved = lookup.boxes[place]!;
  moved.h += 1;
  lookup.update(map, 0);
  expect(lookup.top[place]).not.toBe((moved.baseY ?? 0) + moved.h);
  lookup.invalidate();
  lookup.update(map, 0);
  expect(lookup.top[place]).toBe((moved.baseY ?? 0) + moved.h);
});
