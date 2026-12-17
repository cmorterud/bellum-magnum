import { expect, test } from "vitest";
import { footCycle } from "./foot-placement";
import { advanceCarry, carryOffset, footRoll, gaitBody, gaitLean } from "./locomotion-pose";

test("standing still adds nothing to the body or the boots", () => {
  expect(gaitBody(1.3, 0, 0, 0)).toMatchObject({ bob: 0, sway: 0, roll: 0, hipYaw: 0, chestYaw: 0 });
  expect(footRoll(1.3, 0, 0, 0)).toEqual({ pitch: 0, raise: 0, back: 0 });
});

test("a walker rides highest over the standing leg; a runner sinks lowest there", () => {
  const midStance = (motion: number) => Math.PI * footCycle(0, motion, 0, 0).duty;
  const walkMid = gaitBody(midStance(0.3), 0.3, 0, 0),
    walkStep = gaitBody(midStance(0.3) + Math.PI / 2, 0.3, 0, 0);
  expect(walkMid.bob).toBeGreaterThan(walkStep.bob);
  const runMid = gaitBody(midStance(1), 1, 0, 0),
    runFloat = gaitBody(midStance(1) + Math.PI / 2, 1, 0, 0);
  expect(runMid.bob).toBeLessThan(runFloat.bob - 0.03);
  // Over the left leg the pelvis shifts left and the free right hip drops.
  expect(walkMid.sway).toBeLessThan(-0.02);
  expect(walkMid.roll).toBeLessThan(-3);
  // A quarter cycle on, the pelvis has swung and the chest turns against it.
  const turned = gaitBody(midStance(1) + Math.PI / 2, 1, 0, 0);
  expect(turned.hipYaw).toBeGreaterThan(8);
  expect(Math.sign(turned.chestYaw)).toBe(-1);
});

test("the body leans into a start and is thrown back by a hard stop", () => {
  const cruising = gaitLean(1, 1, 0, 0, 0),
    sprinting = gaitLean(1, 1, 1, 0, 0);
  expect(cruising).toBeLessThan(-3);
  expect(sprinting).toBeLessThan(cruising - 8);
  expect(gaitLean(1, 0.5, 0, 0, 10)).toBeLessThan(gaitLean(1, 0.5, 0, 0, 0) - 8);
  expect(gaitLean(1, 0.5, 0, 0, -12)).toBeGreaterThan(5);
  expect(Math.abs(gaitLean(1, 1, 1, 0, 1e6))).toBeLessThan(40);
});

test("each boot strikes on the heel, rolls off the toe and points through the swing", () => {
  const motion = 0.6,
    { duty } = footCycle(0, motion, 0, 0);
  const at = (cycle: number) => footRoll(cycle * Math.PI * 2, motion, 0, 0);
  expect(at(0.01).pitch).toBeGreaterThan(5); // toe up on landing
  expect(Math.abs(at(duty * 0.45).pitch)).toBeLessThan(1); // flat mid-stance
  const toeOff = at(duty * 0.97);
  expect(toeOff.pitch).toBeLessThan(-20);
  expect(toeOff.raise).toBeGreaterThan(0.05); // heel lifts over the toe
  expect(at(duty + (1 - duty) * 0.1).pitch).toBeLessThan(-10); // toe pointed after lift-off
  expect(at(0.995).pitch).toBeGreaterThan(5); // toe up again for the next strike
});

test("a sprinter kicks the heel up behind; a walker barely lifts it", () => {
  const peak = (motion: number, sprint: number) => {
    let raise = 0,
      back = 0;
    for (let i = 0; i < 200; i++) {
      const r = footRoll((i / 200) * Math.PI * 2, motion, sprint, 0);
      if (!footCycle((i / 200) * Math.PI * 2, motion, sprint, 0).stance) {
        raise = Math.max(raise, r.raise);
        back = Math.max(back, r.back);
      }
    }
    return { raise, back };
  };
  const walk = peak(0.3, 0),
    sprint = peak(1, 1);
  expect(sprint.raise).toBeGreaterThan(0.15);
  expect(sprint.back).toBeGreaterThan(0.05);
  expect(walk.raise).toBeLessThan(sprint.raise / 2);
});

test("a rifle rides at the low ready on the move, at the port at a sprint, and comes up quickly to fire", () => {
  const carry = { low: 0, port: 0 };
  for (let i = 0; i < 60; i++) advanceCarry(carry, false, 1, 0, true, 1 / 60);
  expect(carry.low).toBeGreaterThan(0.95);
  for (let i = 0; i < 60; i++) advanceCarry(carry, false, 1, 1, true, 1 / 60);
  expect(carry.port).toBeGreaterThan(0.95);
  expect(carry.low).toBeLessThan(0.05);
  const port = carryOffset(carry, 0, 1, 0);
  expect(port.pitch).toBeGreaterThan(40); // muzzle up
  expect(port.yaw).toBeGreaterThan(45); // across to the left shoulder
  for (let i = 0; i < 12; i++) advanceCarry(carry, true, 1, 1, true, 1 / 60);
  expect(carry.port + carry.low).toBeLessThan(0.2);
  // Pistols and machine guns are never carried at the port.
  const pistol = { low: 0, port: 0 };
  for (let i = 0; i < 90; i++) advanceCarry(pistol, false, 1, 1, false, 1 / 60);
  expect(pistol.port).toBe(0);
  expect(pistol.low).toBeLessThan(0.7);
});
