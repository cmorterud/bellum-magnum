import { expect, it } from "vitest";
import { bladeRules, bladeView, heldTick } from "./blade-view";
import type { MeleeAttack } from "./melee";

const thrust = (extra: Partial<MeleeAttack> = {}): MeleeAttack => ({
  kind: "bayonet",
  startTick: 0,
  strikeTick: 7,
  endTick: 24,
  yaw: 0,
  struck: true,
  ...extra,
});

it("holds a landed blow on contact for a beat, and plays a missed one straight on", () => {
  const landed = thrust({ landed: true });
  expect([6, 7, 8, 9, 10, 12].map((t) => heldTick(landed, t))).toEqual([6, 7, 7, 7, 8, 10]);
  expect(heldTick(thrust({ whiff: true }), 9)).toBe(9);
  expect(bladeRules.holdTicks).toBe(2);
});

it("presents the blade toward the centre, drives the eye in with a thrust, and keeps the shoulders with the rifle", () => {
  const rest = bladeView(null, 0, 0, 0);
  expect(Object.values(rest).every((v) => v === 0)).toBe(true);
  const shown = bladeView(null, 0, 1, 0);
  expect(shown.x).toBeLessThan(0);
  expect(shown.pitch).toBeGreaterThan(0);
  const driven = bladeView(thrust({ struck: false }), 6, 1, 1);
  expect(driven.z).toBeLessThan(shown.z);
  expect(driven.eyePush).toBeGreaterThan(0.1);
  expect(driven.shoulders).toBeCloseTo((bladeRules.baseDrive + bladeRules.drive) * 0.9);
});

it("jolts the eye and twists the blade out after a hit, and wobbles after a whiff", () => {
  const hit = bladeView(thrust({ landed: true }), 7, 1, 1);
  expect(hit.eyePitch).toBeLessThan(-1);
  expect(Math.max(...[9, 10, 11, 12].map((t) => bladeView(thrust({ landed: true }), t, 1, 0).roll))).toBeGreaterThan(20);
  expect(bladeView(thrust({ landed: true }), 40, 1, 0).eyePitch).toBeGreaterThan(-0.01);
  const rolls = [8, 9, 10, 11, 12].map((t) => bladeView(thrust({ whiff: true }), t, 1, 0).roll);
  expect(rolls.some((r) => r > 1) && rolls.some((r) => r < -1)).toBe(true);
});
