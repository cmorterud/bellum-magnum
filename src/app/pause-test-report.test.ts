import { expect, test } from "vitest";
import { longest, report, rounds, type Waits } from "./pause-test-report";

test("a wait that began before the press and went on after it counts, one that was over doesn't", () => {
  expect(longest([0, 900, 916, 2416, 2432], 1000)).toBe(1500);
  expect(longest([0, 900, 916, 932], 910)).toBe(16);
  expect(longest([], 0)).toBe(0);
});

test("every way is tried twice, once early and once late", () => {
  expect([...rounds].reverse()).toEqual(rounds);
  for (const way of new Set(rounds)) expect(rounds.filter((r) => r === way)).toHaveLength(2);
});

test("the report names what was left out and every wait", () => {
  const w = (picture: number): Waits => ({ picture, page: 5, drawing: 4, call: 1, pictures: 180 });
  const text = report([{ way: "sound", held: false, before: w(17), stop: w(900), go: w(1500), seen: ["tab-hidden@40"] }], "test");
  expect(text).toContain(
    "1. sound kept on, mouse was free: playing 17/5/4/1 (180), pause 900/5/4/1 (180), resume 1500/5/4/1 (180), tab-hidden@40",
  );
});
