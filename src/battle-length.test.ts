import { expect, it } from "vitest";
import { battleLength, battleSeconds } from "./battle-length";
import { battleModes } from "./battle-modes";
import { battlefields } from "./battlefields";
import { ctfRules } from "./ctf";
import { lullRules } from "./lull";
import { mapTraits } from "./map-traits";
import { offensiveDuration } from "./offensive";

// Cody, 2027-01-01: every battle takes 8 to 10 minutes. What bots make of it is
// measured with tools/match-analytics.ts; this keeps the clocks from drifting.
it("gives no mode on any map a clock far outside 8 to 10 minutes", () => {
  expect(battleSeconds({ scoring: "domination" })).toBe(battleLength.domination);
  expect(battleSeconds({ scoring: "ctf" }) + ctfRules.overtimeTicks / 30).toBeLessThanOrEqual(600);
  for (const field of battlefields) {
    if (mapTraits(field).practice || mapTraits(field).missionOnly) continue;
    for (const { id, map } of battleModes(field)) {
      const plan = map.offensive;
      if (id === "hold" || id === "mission" || !plan) continue;
      // An attack that takes nothing still lasts seven minutes, and one that
      // takes every line on its last second, with the quiet after each, twelve.
      expect(plan.clock.start, field.id).toBeGreaterThanOrEqual(420);
      const quiet = plan.lull ? ((plan.phases.length - 1) * lullRules.ticks) / 30 : 0;
      expect(offensiveDuration(plan) / 30 + quiet, field.id).toBeLessThanOrEqual(720);
    }
  }
});
