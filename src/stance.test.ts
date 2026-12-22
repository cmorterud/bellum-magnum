import { expect, test } from "vitest";
import { footRules } from "./foot-placement";
import { advanceStance, stanceBody, stanceFeet, stanceRules, stanceSink, type Stance } from "./stance";

const settled = (braced: boolean, crouched: boolean) => advanceStance(undefined, 3, 1, true, braced, crouched, 0);

test("a soldier put on the field starts in his stance; after that he eases from one to the next", () => {
  const s = settled(true, false);
  expect(s).toMatchObject({ braced: 1, kneel: 0, weight: 0 });
  advanceStance(s, 3, 1, true, false, true, 1 / 60);
  expect(s.braced).toBeGreaterThan(0.5);
  expect(s.kneel).toBeLessThan(0.5);
  for (let i = 0; i < 120; i++) advanceStance(s, 3, 1, true, false, true, 1 / 60);
  expect(s.kneel).toBeCloseTo(1, 3);
  // Walking off, he is in no stance at all.
  for (let i = 0; i < 240; i++) advanceStance(s, 3, 1, false, false, true, 1 / 60);
  expect(Math.abs(s.braced) + Math.abs(s.kneel) + Math.abs(s.weight)).toBeLessThan(0.01);
});

test("behind the rifle the left foot leads and the body is turned off the target; at ease one leg has the weight", () => {
  const [left, right] = stanceFeet(true, false, 1).map((f) => ({ ...f }));
  expect(left.ahead).toBeGreaterThan(0.1);
  expect(right.ahead).toBeLessThan(-0.1);
  expect(stanceBody(settled(true, false)).hips).toBe(stanceRules.hips);
  const ease = settled(false, false);
  expect(Math.abs(ease.weight)).toBe(1);
  expect(stanceBody(ease).hips).toBe(0);
});

test("every stance leaves both boots within reach of the hips, and only the kneeling man's rear heel is up", () => {
  const hip = 0.8275,
    leg = footRules.thigh + footRules.calf;
  for (const [braced, s] of [
    [true, settled(true, false)],
    [false, settled(false, false)],
  ] as [boolean, Stance][]) {
    const feet = stanceFeet(braced, false, s.weight),
      height = hip - stanceSink(s, feet, hip);
    for (const f of feet) {
      expect(Math.hypot(height, f.ahead)).toBeLessThan(leg);
      expect(f.heel).toBe(0);
    }
  }
  const [front, rear] = stanceFeet(false, true, 0);
  expect(front.heel).toBe(0);
  expect(rear.heel).toBeGreaterThan(45);
});
