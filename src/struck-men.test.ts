import { expect, it } from "vitest";
import { flinchTicks, hitFlinch, type HitRecord } from "./hit-reaction";
import { StruckMen, struckRules } from "./struck-men";

const hit = { zone: "chest", side: 1, front: true, strength: 1 } as const;
const record = (tick: number): HitRecord => ({ ...hit, tick });

it("has him moving on the very picture of the mark, harder than the battle's own flinch", () => {
  const men = new StruckMen();
  men.strike(4, hit, 100);
  expect(men.has(4)).toBe(true);
  men.begin(99.5);
  expect(men.flinch(4, null, 99.5).twist).toBeLessThan(-10);
  men.begin(100.5);
  expect(men.flinch(4, null, 100.5).twist).toBeCloseTo(struckRules.force * hitFlinch(record(0), 2).twist);
});

it("does not flinch twice when the battle's record of the blow comes late, but does for the next", () => {
  const men = new StruckMen();
  men.strike(4, hit, 100);
  men.begin(95);
  men.begin(95 + flinchTicks.chest);
  expect(men.has(4)).toBe(false);
  const late = 95 + flinchTicks.chest;
  expect(hitFlinch(record(100), late).twist).not.toBeCloseTo(0);
  expect(men.flinch(4, record(100), late).twist).toBeCloseTo(0);
  expect(men.flinch(4, record(101), 102.5).twist).toBeCloseTo(hitFlinch(record(101), 102.5).twist);
});

it("moves a far man more, and jolts a falling one only as he starts to fall", () => {
  const men = new StruckMen();
  men.strike(1, hit, 100, 0);
  men.strike(2, hit, 100, 500);
  men.begin(100);
  expect(men.flinch(2, null, 101).twist / men.flinch(1, null, 101).twist).toBeCloseTo(struckRules.most);
  expect(men.jolt(1, 101)!.pitch).toBeGreaterThan(0);
  expect(men.jolt(1, 100 + struckRules.fall)).toBeUndefined();
  expect(men.jolt(3, 101)).toBeUndefined();
});

it("leaves other men to the battle and forgets the struck in time", () => {
  const men = new StruckMen();
  expect(men.flinch(9, record(10), 11)).toEqual(hitFlinch(record(10), 11));
  men.strike(4, hit, 100);
  men.begin(100);
  men.begin(100 + struckRules.covered + 1);
  expect(men.flinch(4, record(100), 101)).toEqual(hitFlinch(record(100), 101));
});
