import { expect, test } from "vitest";
import { longest, report, rounds, type Waits } from "./pause-test-report";

test("a wait that began before the press and went on after it counts, one that was over doesn't", () => {
  expect(longest([0, 900, 916, 2416, 2432], 1000, 2440)).toBe(1500);
  expect(longest([0, 900, 916, 932], 910, 940)).toBe(16);
});

test("a page that stood still to the end is told of", () => {
  expect(longest([0, 900, 916], 1000, 4000)).toBe(3084);
});

test("both ways are tried as often, neither only late", () => {
  for (const way of ["kept", "follows"] as const) expect(rounds.filter((r) => r === way)).toHaveLength(rounds.length / 2);
});

test("the report names the way and every wait", () => {
  const w = (picture: number): Waits => ({ picture, page: 5, drawing: 4, call: 1, pictures: 180 });
  const text = report([{ way: "follows", held: false, before: w(17), stop: w(900), go: w(1500), seen: ["tab-hidden@40"] }], "test");
  expect(text).toContain(
    "1. size follows the bar, mouse was free: playing 17/5/4/1 (180), pause 900/5/4/1 (180), resume 1500/5/4/1 (180), tab-hidden@40",
  );
});
