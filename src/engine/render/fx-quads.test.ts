import { expect, it } from "vitest";
import { FxQuads, quadIn } from "./fx-quads";

it("draws the same quad from numbers written in place as from numbers handed over", () => {
  const over = new FxQuads(4),
    placed = new FxQuads(4),
    view = { x: 1.2, y: 0.7 };
  for (const q of [over, placed]) q.begin([1, 2, 3], [0.8, 0, 0.6], [0, 1, 0], view);
  over.sprite(4.1, 5.2, -6.3, 0.7, 0.9, 0.4, 5, 0.2, 0.4, 0.6, 0.8);
  over.axial(4.1, 5.2, -6.3, 1, 2, -3, 1.7, 0.3, 6, 0.2, 0.4, 0.6, 0.8);
  const n = placed.now;
  const put = (numbers: Partial<Record<keyof typeof quadIn, number>>) => {
    for (const [name, value] of Object.entries(numbers)) n[quadIn[name as keyof typeof quadIn]] = value;
  };
  const colour = { r: 0.2, g: 0.4, b: 0.6, a: 0.8 };
  put({ x: 4.1, y: 5.2, z: -6.3, width: 0.7 });
  expect(placed.inViewNow()).toBe(over.inView(4.1, 5.2, -6.3, 0.7));
  put({ length: 0.9, roll: 0.4, ...colour });
  expect(placed.spriteNow(5)).toBe(true);
  put({ dx: 1, dy: 2, dz: -3, length: 1.7, width: 0.3 });
  expect(placed.axialNow(6)).toBe(true);
  expect(placed.count).toBe(over.count);
  expect(placed.positions).toEqual(over.positions);
  expect(placed.uvs).toEqual(over.uvs);
  expect(placed.colors).toEqual(over.colors);
});
