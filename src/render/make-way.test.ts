import { describe, expect, it } from "vitest";
import { stepAside, wayRules } from "./make-way";

/** Walks past a comrade `right` metres off the line at 2 m a second and gives how near he is ever drawn. */
function pass(right: number) {
  const s = { side: right < 0 ? -1 : 1, by: 0 };
  let nearest = Infinity,
    jump = 0,
    was = 0;
  for (let ahead = 2; ahead > -2; ahead -= 2 / 60) {
    const by = stepAside(s, ahead, right, 1 / 60);
    nearest = Math.min(nearest, Math.hypot(ahead, right + by));
    jump = Math.max(jump, Math.abs(by - was));
    was = by;
  }
  return { nearest, jump, left: s.by };
}

describe("comrades making way", () => {
  it("keeps a comrade's head clear of the player's eye, and puts him back", () => {
    for (const right of [-0.4, -0.05, 0, 0.1, 0.5]) {
      const { nearest, jump, left } = pass(right);
      expect(nearest).toBeGreaterThan(0.5);
      expect(jump).toBeLessThan(0.05);
      expect(Math.abs(left)).toBeLessThan(0.02);
    }
  });
  it("leaves a man alone who is not in the way", () => {
    expect(stepAside({ side: 1, by: 0 }, 0, wayRules.berth + 0.05, 1 / 60)).toBe(0);
    expect(stepAside({ side: 1, by: 0 }, wayRules.reach, 0, 1 / 60)).toBe(0);
  });
});
