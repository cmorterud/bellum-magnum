import { expect, it } from "vitest";
import { byDay, nearDay, updated } from "./whats-new";

const now = new Date(2026, 11, 31, 1);

it("says when the game last changed, by the visitor's own calendar", () => {
  expect(updated("2026-12-31", now)).toBe("Updated today");
  expect(updated("2026-12-30", now)).toBe("Updated yesterday");
  expect(updated("2026-12-28", now)).toBe("Updated 28 December");
  // Written where the next day had already begun.
  expect(updated("2027-01-01", now)).toBe("Updated today");
  expect(nearDay("2026-12-29", now)).toBeUndefined();
});

it("shows no date once nothing has changed for two weeks", () => {
  expect(updated("2026-12-17", now)).toBe("Updated 17 December");
  expect(updated("2026-12-16", now)).toBeUndefined();
});

it("keeps the lines of a day together", () => {
  const line = (date: string, text: string) => ({ date, text });
  expect(byDay([line("2026-12-30", "a"), line("2026-12-30", "b"), line("2026-12-28", "c")]).map((d) => d.lines.length)).toEqual([2, 1]);
});
