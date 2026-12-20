import { expect, it } from "vitest";
import { InputRate } from "./input-rate";
import { ticksPerSecond as coopTickRate } from "../engine/tick";

const tickMs = 1000 / coopTickRate;

it("accepts the normal input cadence, slow-frame catch-ups and a stalled connection's backlog", () => {
  const rate = new InputRate(0);
  let now = 0;
  // Five minutes at 30 a second, a slow frame's six owed inputs at once every second.
  for (let second = 0; second < 300; second++) {
    for (let i = 0; i < 24; i++) expect(rate.take((now += tickMs))).toBe("accept");
    now += tickMs * 6;
    for (let i = 0; i < 6; i++) expect(rate.take(now)).toBe("accept");
  }
  // A five-second network stall delivers 150 inputs in one go, then the cadence resumes.
  now += 5000;
  for (let i = 0; i < 150; i++) expect(rate.take(now)).toBe("accept");
  for (let i = 0; i < coopTickRate * 60; i++) expect(rate.take((now += tickMs))).toBe("accept");
});

it("drops traffic past the soft limit and only closes a sustained flood", () => {
  const rate = new InputRate(0);
  // A page sending twice as fast as it should: never closed, the excess dropped.
  const verdicts = Array.from({ length: 60 * 30 }, (_, i) => rate.take((i * 1000) / 60));
  expect(verdicts).not.toContain("flood");
  expect(verdicts.filter((v) => v === "drop").length).toBeGreaterThan(0);
  // A flood of thousands a second is closed within a fraction of a second.
  const flood = new InputRate(0);
  let closedAt = -1;
  for (let i = 0; i < 2000 && closedAt < 0; i++) if (flood.take(i * 0.2) === "flood") closedAt = i * 0.2;
  expect(closedAt).toBeGreaterThan(0);
  expect(closedAt).toBeLessThan(200);
  // The burst never grows past its cap, however long the connection idles.
  const idle = new InputRate(0);
  const late = Array.from({ length: 400 }, () => idle.take(600_000));
  expect(late.filter((v) => v === "accept").length).toBe(180);
  expect(late).toContain("flood");
});
