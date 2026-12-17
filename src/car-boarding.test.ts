import { expect, test } from "vitest";
import { carBoardingRules, carStepFrame, startCarStep } from "./car-boarding";

const ground = { x: 0, y: 0, z: 0, yaw: 0 },
  seat = { x: 1.1, y: 0.5, z: 0.2, yaw: Math.PI / 2 };

test("boarding steps up over the side onto the seat instead of jumping there", () => {
  const step = startCarStep("", "1:driver", ground, seat, 100, false, true)!;
  expect(step.kind).toBe("board");
  const frames = Array.from({ length: 18 }, (_, i) => carStepFrame(step, seat, 100 + i)!);
  // Starts where he stood, ends on the seat, never moves more than a few centimetres a frame at 30 Hz.
  expect(frames[0]).toMatchObject({ x: 0, y: 0, z: 0 });
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i];
    expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.2);
  }
  // Over the side: higher than the straight line to the seat mid-step.
  const mid = carStepFrame(step, seat, 109)!;
  expect(mid.y).toBeGreaterThan(seat.y * mid.t + 0.15);
  expect(mid.leg).toBeGreaterThan(0.8);
  const last = carStepFrame(step, seat, 117)!;
  expect(Math.hypot(last.x - seat.x, last.z - seat.z)).toBeLessThan(0.05);
  expect(last.seated).toBeGreaterThan(0.95);
  expect(carStepFrame(step, seat, 100 + carBoardingRules.boardSeconds * 30)).toBeUndefined();
});

test("climbing out drops to the ground at the end; the seat moving carries the step's start", () => {
  const step = startCarStep("1:pillion", "", seat, ground, 0, true, false)!;
  expect(step.kind).toBe("exit");
  const early = carStepFrame(step, ground, 3)!;
  expect(early.y).toBeGreaterThan(seat.y * 0.9);
  expect(carStepFrame(step, ground, 13)!.seated).toBeLessThan(0.05);
});

test("no step for a first sight, an unchanged place, or a far jump such as a respawn", () => {
  expect(startCarStep(undefined, "1:driver", ground, seat, 0, false, true)).toBeUndefined();
  expect(startCarStep("1:driver", "1:driver", ground, seat, 0, true, true)).toBeUndefined();
  expect(startCarStep("", "1:driver", ground, { x: 30, z: 0 }, 0, false, true)).toBeUndefined();
  expect(startCarStep("1:driver", "1:pillion", seat, seat, 0, true, true)!.kind).toBe("swap");
});
