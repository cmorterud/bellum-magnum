import { expect, it } from "vitest";
import { InputRate } from "./input-rate";
import { stepsPerSecond } from "../engine/tick";

// The fastest room: 60 steps a second, an input for each.
const rate60 = stepsPerSecond(0.5),
  stepMs = 1000 / rate60;

it("accepts the normal input cadence, slow-frame catch-ups and a stalled connection's backlog", () => {
  const rate = new InputRate(0);
  let now = 0;
  // Five minutes at 60 a second, a slow frame's twelve owed inputs at once every second.
  for (let second = 0; second < 300; second++) {
    for (let i = 0; i < 48; i++) expect(rate.take((now += stepMs))).toBe("accept");
    now += stepMs * 12;
    for (let i = 0; i < 12; i++) expect(rate.take(now)).toBe("accept");
  }
  // A five-second network stall delivers 300 inputs in one go, then the cadence resumes.
  now += 5000;
  for (let i = 0; i < 300; i++) expect(rate.take(now)).toBe("accept");
  for (let i = 0; i < rate60 * 60; i++) expect(rate.take((now += stepMs))).toBe("accept");
});

it("drops traffic past the soft limit and only closes a sustained flood", () => {
  const rate = new InputRate(0);
  // A page sending twice as fast as it should: never closed, the excess dropped.
  const verdicts = Array.from({ length: 120 * 30 }, (_, i) => rate.take((i * 1000) / 120));
  expect(verdicts).not.toContain("flood");
  expect(verdicts.filter((v) => v === "drop").length).toBeGreaterThan(0);
  // A flood of thousands a second is closed within a second.
  const flood = new InputRate(0);
  let closedAt = -1;
  for (let i = 0; i < 10_000 && closedAt < 0; i++) if (flood.take(i * 0.2) === "flood") closedAt = i * 0.2;
  expect(closedAt).toBeGreaterThan(0);
  expect(closedAt).toBeLessThan(1000);
  // The burst never grows past its cap, however long the connection idles.
  const idle = new InputRate(0);
  const late = Array.from({ length: 4000 }, () => idle.take(600_000));
  expect(late.filter((v) => v === "accept").length).toBe(360);
  expect(late).toContain("flood");
});

it("keeps a player whose inputs waited most of a minute and came at once", () => {
  const rate = new InputRate(0),
    now = 50_000,
    waited = Array.from({ length: 50 * rate60 }, () => rate.take(now));
  expect(waited).not.toContain("flood");
  // The room takes only the first few seconds of them.
  expect(waited.filter((v) => v === "accept").length).toBe(360);
});
