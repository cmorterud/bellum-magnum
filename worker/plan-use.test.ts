import { describe, expect, it } from "vitest";
import { monthStart, planCheck, serverCheck } from "./plan-use";

const at = (...date: Parameters<typeof Date.UTC>) => Date.UTC(...date) / 1000;

describe("what online play has used of the plan", () => {
  it("counts from the 1st, from the day the plan was bought, and for no more than Cloudflare answers", () => {
    expect(monthStart(at(2027, 1, 10, 5))).toBe(at(2027, 1, 1));
    expect(monthStart(at(2026, 11, 30, 5))).toBe(at(2026, 11, 29));
    expect(monthStart(at(2027, 0, 31, 12))).toBe(at(2027, 0, 1, 12));
  });
  it("is fine up to what the plan includes", () => {
    const { level, text } = planCheck({ requests: 100_000, playerMinutes: 2_000, roomMinutes: 1_000 });
    expect(level).toBe("good");
    expect(text).toContain("about 46% of");
  });
  it("says what going over has cost", () => {
    // 2,900,000 requests: two millions begun.
    const some = planCheck({ requests: 200_000, playerMinutes: 15_000, roomMinutes: 5_000 });
    expect(some).toMatchObject({ level: "look", text: expect.stringContaining("$0.30 extra") });
    // Rooms full of nobody: 460,800 GB-seconds.
    expect(planCheck({ requests: 0, playerMinutes: 0, roomMinutes: 60_000 }).text).toContain("$12.50 extra");
  });
  it("holds the battle servers' hours against our own limit", () => {
    expect(serverCheck({ hours: 1.24, limit: 100 })).toMatchObject({
      level: "good",
      text: expect.stringContaining("run 1.2 of the 100 hours"),
    });
    expect(serverCheck({ hours: 85, limit: 100 }).level).toBe("look");
    expect(serverCheck({ hours: 100.2, limit: 100 }).text).toContain("until next month");
  });
});
