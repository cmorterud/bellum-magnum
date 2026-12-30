import { describe, expect, it } from "vitest";
import { compare, heardOf, luckOf, type Release, releaseCheck, type VisitSum, visitsQuery } from "./release-watch";

const minute = 60_000,
  live = 1_800_000_000_000;
const release: Release = { build: "new1234", since: live, looks: 1, told: [] };
const visits = (n: number, more: Partial<VisitSum> = {}): VisitSum[] =>
  Array.from({ length: n }, () => ({
    ...{ build: "new1234", first: live + minute, pressed: 1, opened: 1, failed: 0, stuck: 0, errors: 0, minutes: 3, fps: 60 },
    ...more,
  }));
const old = { build: "old1234", first: live - 60 * minute };
const worse = (sums: VisitSum[]) =>
  compare(release, sums)
    .findings.filter((f) => f.worse)
    .map((f) => f.id);

describe("a release beside the week before", () => {
  it("knows how likely luck is", () => {
    expect(luckOf(0, 10, 0.1)).toBe(1);
    expect(luckOf(1, 1, 0.1)).toBeCloseTo(0.1);
    expect(luckOf(3, 3, 0.1)).toBeCloseTo(0.001);
    expect(luckOf(2, 10, 0.1)).toBeCloseTo(0.2639, 3);
  });
  it("tells of a broken Play from three visits, not from two", () => {
    const before = visits(100, old);
    expect(worse([...before, ...visits(3, { opened: 0, failed: 1, minutes: 0 })])).toEqual(["loads"]);
    expect(worse([...before, ...visits(2, { opened: 0, failed: 1, minutes: 0 })])).toEqual([]);
  });
  it("takes minutes played as a battle that opened, whatever word of it got lost", () => {
    expect(worse([...visits(100, old), ...visits(9, { opened: 0, stuck: 1 })])).toEqual([]);
  });
  it("keeps quiet about what was as common before", () => {
    const before = [...visits(80, old), ...visits(20, { ...old, fps: 15, errors: 1 })];
    expect(worse([...before, ...visits(16), ...visits(5, { fps: 15, errors: 1 })])).toEqual([]);
    expect(worse([...before, ...visits(6), ...visits(15, { fps: 15 })])).toEqual(["slow"]);
  });
  it("leaves out those who only left, and tabs still on an older version", () => {
    expect(worse([...visits(100, old), ...visits(9, { opened: 0, minutes: 0 })])).toEqual([]);
    expect(worse([...visits(100, old), ...visits(9, { build: "old1234", errors: 1 })])).toEqual([]);
  });
});

it("takes a going back for a release, but not the last copies of the one before", () => {
  const first = heardOf(undefined, "old1234", live),
    second = heardOf(first, "new1234", live + 60 * minute);
  expect(second).toMatchObject({ build: "new1234", before: "old1234" });
  expect(heardOf(second, "old1234", live + 62 * minute)).toBe(second);
  expect(heardOf(second, "old1234", live + 90 * minute)).toMatchObject({ build: "old1234", since: live + 90 * minute });
});

it("asks about waits in milliseconds, as the page tells them", () => {
  expect(visitsQuery(live).query).toContain("double5 >= 29000");
});

it("has a line for the health page", () => {
  const seen = (n: number, bad = 0) => ({
    ...release,
    last: { at: live, ...compare(release, [...visits(100, old), ...visits(n), ...visits(bad, { errors: 1 })]) },
  });
  expect(releaseCheck(null).level).toBe("quiet");
  expect(releaseCheck(release).level).toBe("quiet");
  expect(releaseCheck(seen(5)).level).toBe("quiet");
  expect(releaseCheck(seen(50)).level).toBe("good");
  expect(releaseCheck(seen(10, 6))).toMatchObject({
    level: "bad",
    text: expect.stringContaining("6 of 16 visits met a script error (0 of 100 before)"),
  });
});
