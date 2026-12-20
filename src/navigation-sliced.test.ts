import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

// The briefing builds the navigation graph in slices (prepareNavigationWork).
// A match on that graph must play exactly as on one built in a single call.
// Fresh modules each time, so the two runs share no cached graph.
async function playAfter(prepare: "whole" | "sliced") {
  vi.resetModules();
  const sim = {
    ...(await import("./simulation")),
    ...(await import("./navigation")),
    ...(await import("./collision-world")),
    ...(await import("./bot-brain")),
    ...(await import("./command")),
  };
  const { trenchMap } = await import("./trench-map");
  const { runSliced } = await import("./engine/sliced-work");
  const { battlePerformance } = await import("./engine/battle-performance");
  if (prepare === "whole") sim.prepareNavigation(trenchMap);
  else await runSliced(sim.prepareNavigationWork(trenchMap), { budgetMs: 1 });
  battlePerformance.enabled = true;
  battlePerformance.reset();
  const g = new sim.Game(new sim.WorldCollision(trenchMap), true, 401, 12345, undefined, { map: trenchMap });
  sim.prepareNavigation(g.map);
  const hash = createHash("sha256");
  try {
    for (let i = 0; i < 400; i++) {
      g.step(g.players[0].hp > 0 ? sim.botCommand(g, g.players[0]) : sim.idle());
      if (i === 0) expect(battlePerformance.summary().stages.navigationBuild).toBeUndefined();
      hash.update(JSON.stringify(g.events));
    }
  } finally {
    battlePerformance.enabled = false;
  }
  hash.update(JSON.stringify(g.snapshot()));
  return hash.digest("hex");
}

describe("navigation built in slices", () => {
  it("plays a match identically to the graph built in one call", async () => {
    expect(await playAfter("sliced")).toBe(await playAfter("whole"));
  }, 120_000);
});
