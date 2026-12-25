import { expect, it } from "vitest";
import { engineAt, engineLoop } from "./airship-ride-sound";

it("makes an engine loop with no tick where its ends meet, louder the nearer it is", () => {
  const loop = engineLoop();
  let peak = 0,
    step = 0;
  for (let i = 0; i < loop.length; i++) {
    expect(Number.isFinite(loop[i])).toBe(true);
    peak = Math.max(peak, Math.abs(loop[i]));
    if (i) step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
  }
  expect(peak).toBeGreaterThan(0.2);
  expect(peak).toBeLessThan(1.6);
  expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(step);
  expect(engineAt(0)).toBe(1);
  expect(engineAt(60)).toBeLessThan(0.05);
});
