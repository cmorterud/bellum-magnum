import { expect, test } from "vitest";
import { classKitLook } from "./class-kit-look";
import { headRules, headState, lookAbout, turnHead } from "./head-turn";
import { soldierClassIds } from "./soldier-classes";
import { factionKit, headScale, type KitFaction } from "./soldier-kit";

const level = { x: 0, y: 0, z: 0, w: 1 };
const settle = (yaw: number, pitch: number, limit = 1) => {
  const s = headState();
  for (let i = 0; i < 240; i++) turnHead(s, level, 0, { yaw, pitch, roll: 0 }, limit, headRules.aimRate, 1 / 60);
  const [x, y, z, w] = [...s.turn];
  expect(Math.hypot(x, y, z, w)).toBeCloseTo(1, 5);
  return (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI;
};

test("a head turns to what he looks at, no further than a neck goes", () => {
  expect(settle(0, 0)).toBeCloseTo(0, 3);
  expect(settle(30, 0)).toBeCloseTo(30, 0);
  expect(settle(170, 0)).toBeLessThanOrEqual(headRules.yaw + 0.5);
  // An iron plate or a mask holds it.
  expect(settle(60, 0, 0)).toBeCloseTo(0, 3);
});

test("men glance about each in their own time, within reach of the neck", () => {
  const out = { yaw: 0, pitch: 0, roll: 0 },
    seen = new Set<string>();
  for (let id = 0; id < 12; id++) {
    lookAbout(id, 10, out);
    expect(Math.abs(out.yaw)).toBeLessThanOrEqual(headRules.lookYaw + 1);
    seen.add(out.yaw.toFixed(1));
  }
  expect(seen.size).toBeGreaterThan(6);
});

test("a stretcher or a spade on his back stays put as his head turns, and his hat goes with it", () => {
  const armies: KitFaction[] = ["british", "french", "german", "anzac", "ottoman"];
  for (const army of armies)
    for (const cls of soldierClassIds)
      for (let look = 0; look < 8; look++)
        for (const { name, at, size, parent } of [
          ...factionKit(army, "#777777", "#777777", look),
          ...classKitLook(cls, army, army === "anzac" || army === "ottoman"),
        ]) {
          if (parent === "hips" || at[1] + size[1] / 2 < headRules.neck.from) continue;
          // As soldier-build.ts draws what is on a head.
          const scale = at[1] > 0.55 ? headScale : 1,
            [near, far] = [-1, 1].map((end) => (at[2] + (end * size[2]) / 2) * scale);
          if (/stretcher|spade|tool|back strap|drum|coil|on his back/.test(name))
            expect(near, `${army} ${name}`).toBeGreaterThan(headRules.back);
          else expect(far, `${army} ${name}`).toBeLessThan(headRules.back);
        }
});
