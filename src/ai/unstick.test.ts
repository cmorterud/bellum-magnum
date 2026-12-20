import { expect, it } from "vitest";
import { aimWander } from "./aim";
import { freshAwareness, seededSample, trackTarget } from "./senses";
import { unstickRules, unstickStep, type StuckQuery } from "./unstick";

it("steps a bot off when it presses on without moving, first way the ground allows", () => {
  const bot = { x: 0, z: 0 };
  // Wedged facing +z; only a step towards -x gets anywhere.
  const query = (tick: number): StuckQuery => ({
    tick,
    pressing: true,
    watched: true,
    wanders: false,
    routeless: false,
    toward: () => ({ x: 0, z: 10 }),
    steps: (x) => x < -0.5,
  });
  let answer;
  for (let tick = 0; tick <= unstickRules.ticks && !answer; tick++) answer = unstickStep(bot, query(tick));
  expect(answer?.carry).toBe(false);
  expect(answer!.x).toBeLessThan(-0.5);
  // The step carries on for its few ticks.
  expect(unstickStep(bot, query(unstickRules.ticks + 1))?.carry).toBe(true);
  // A bot that moves is never stepped off.
  const walker = { x: 0, z: 0 };
  for (let tick = 0; tick < 200; tick++) {
    walker.z += 0.2;
    expect(unstickStep(walker, query(tick))).toBeUndefined();
  }
});

it("keeps senses and aim drift repeatable", () => {
  expect(seededSample(4, 100, 7)).toBe(seededSample(4, 100, 7));
  const a = freshAwareness();
  trackTarget(a, 10, 0, 1, 0);
  trackTarget(a, 40, 3, 1, 0);
  expect(a.velocity.x).toBeCloseTo(3 * 0.35);
  const w = aimWander(5, 123);
  expect(Math.hypot(w.yaw, w.pitch)).toBeLessThanOrEqual(1);
  expect(aimWander(5, 123)).toEqual(w);
});
