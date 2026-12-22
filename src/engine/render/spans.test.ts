import { expect, test } from "vitest";
import { give, type Span, take } from "./spans";

test("room given back in any order is one stretch again", () => {
  const free: Span[] = [{ from: 0, size: 10 }],
    [a, b, c] = [3, 4, 3].map((n) => take(free, n)!);
  expect([a, b, c].map((s) => s.from)).toEqual([0, 3, 7]);
  expect(free).toEqual([]);
  expect(take(free, 1)).toBeUndefined();
  give(free, a);
  give(free, c);
  expect(free).toEqual([a, c]);
  // The first with room, cut to size.
  expect(take(free, 2)).toEqual({ from: 0, size: 2 });
  expect(take(free, 2)).toEqual({ from: 7, size: 2 });
  give(free, { from: 0, size: 2 });
  give(free, { from: 7, size: 2 });
  give(free, b);
  expect(free).toEqual([{ from: 0, size: 10 }]);
});
