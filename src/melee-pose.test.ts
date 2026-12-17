import { expect, test } from "vitest";
import { meleeRules, type MeleeAttack } from "./melee";
import { meleeBody, parryFlinch, parryTicks } from "./melee-pose";

const attack = (kind: MeleeAttack["kind"]): MeleeAttack => {
  const rule = meleeRules[kind];
  return { kind, startTick: 100, strikeTick: 100 + rule.windup, endTick: 100 + rule.duration, yaw: 0, struck: false };
};

test("a bayonet thrust gathers back, then lunges forward and down over the front foot at the strike", () => {
  const a = attack("bayonet");
  const gathered = meleeBody(a, a.strikeTick - 3),
    struck = meleeBody(a, a.strikeTick + 1);
  expect(gathered.ahead).toBeLessThan(0);
  expect(gathered.reach).toBeLessThan(0);
  expect(struck.ahead).toBeGreaterThan(0.25);
  expect(struck.drop).toBeGreaterThan(0.07);
  expect(struck.lean).toBeGreaterThan(12);
  expect(struck.reach).toBeGreaterThan(0.03);
  const done = meleeBody(a, a.endTick);
  expect(Math.abs(done.ahead)).toBeLessThan(0.02);
  expect(meleeBody(a, a.startTick).ahead).toBe(0);
});

test("a butt-stroke winds across the body, drives the butt up through the strike and follows through", () => {
  const a = attack("butt");
  const wound = meleeBody(a, a.strikeTick - 3),
    struck = meleeBody(a, a.strikeTick + 1),
    follow = meleeBody(a, a.strikeTick + 5);
  expect(wound.twist).toBeLessThan(-15);
  expect(struck.rifleLift).toBeGreaterThan(0.05);
  expect(follow.twist).toBeGreaterThan(20);
  expect(Math.abs(meleeBody(a, a.endTick).twist)).toBeLessThan(2);
});

test("a charge runs low with the bayonet levelled, drives through the man at the strike, and recovers upright", () => {
  const a = attack("charge");
  const run = meleeBody(a, a.startTick + 20);
  expect(run.lean).toBeGreaterThan(12);
  expect(run.twist).toBeLessThan(-10);
  expect(run.riflePitch).toBeLessThan(0);
  const hit = { ...a, struck: true, strikeTick: 130, endTick: 160 };
  expect(meleeBody(hit, 133).ahead).toBeGreaterThan(run.ahead + 0.15);
  const done = meleeBody(hit, 160);
  expect(Math.abs(done.ahead) + Math.abs(done.lean)).toBeLessThan(0.5);
});

test("the struck man is rocked back with his rifle knocked across him, then recovers", () => {
  expect(parryFlinch(-1)).toBeNull();
  expect(parryFlinch(parryTicks)).toBeNull();
  const peak = parryFlinch(2)!;
  expect(peak.back).toBeGreaterThan(0.1);
  expect(peak.rifleRoll).toBeGreaterThan(30);
  expect(parryFlinch(parryTicks - 1)!.back).toBeLessThan(0.02);
});
