import { expect, it } from "vitest";
import { SpareTime, spareRules } from "./spare-time";

function clocked() {
  const clock = { at: 100 };
  const spare = new SpareTime(() => clock.at);
  // A frame that was busy for `before` ms when it starts to draw.
  const frame = (before = 0) => {
    spare.begin();
    clock.at += before;
    spare.open();
  };
  const job = (takes: number) => (ms: number) => {
    clock.at += takes;
    return ms;
  };
  return { spare, frame, job };
}

it("shares one allowance between a frame's late jobs", () => {
  const { spare, frame, job } = clocked();
  frame();
  expect(spare.give("ground", 10, job(3))).toBe(spareRules.frameMs);
  expect(spare.give("walls", 10, job(3))).toBe(spareRules.frameMs - 3);
  expect(spare.give("plants", 10, job(3))).toBeUndefined();
  frame();
  expect(spare.give("plants", 1.5, job(1))).toBe(1.5);
});

it("leaves a frame that was busy already alone, but no job for ever", () => {
  const { spare, frame, job } = clocked();
  for (let i = 0; i < spareRules.mostWait; i++) {
    frame(20);
    expect(spare.give("ground", 4, job(1))).toBeUndefined();
  }
  frame(20);
  expect(spare.give("ground", 4, job(1))).toBe(spareRules.leastMs);
  frame(20);
  expect(spare.give("ground", 4, job(1))).toBeUndefined();
});

it("gives an ordinary frame's jobs all they ask for, and a review's every time", () => {
  const { spare, frame, job } = clocked();
  frame(spareRules.usualMs);
  expect(spare.give("ground", spareRules.frameMs, job(0))).toBe(spareRules.frameMs);
  spare.whole = true;
  frame(100);
  for (let i = 0; i < 3; i++) expect(spare.give("ground", 4, job(50))).toBe(4);
});
