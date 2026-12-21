import { describe, expect, it } from "vitest";
import { botFragRules, fragAllowed, scatteredAim, spendFrag, type FragStore } from "./bot-frag-rules";
import type { Game } from "./simulation";

// Only what the rules read from a game.
const game = (size: number, tick = 0) =>
  ({
    tick,
    seed: 7,
    players: Array.from({ length: size * 2 }, (_, i) => ({ id: i, team: i < size ? "blue" : "red" })),
  }) as unknown as Game;

describe("bot frag allowance", () => {
  it("refills with the side's size, so a big side throws no more per soldier than a small one", () => {
    for (const size of [6, 50]) {
      const g = game(size),
        store: FragStore = {};
      let thrown = 0;
      // Throw whenever allowed, checked every half second, for ten minutes.
      for (g.tick = 0; g.tick < 10 * 60 * 30; g.tick += 15)
        while (fragAllowed(g, store, "blue", "hand")) {
          spendFrag(g, store, "blue", "hand");
          thrown++;
        }
      const perSoldierPerMinute = thrown / size / 10;
      expect(perSoldierPerMinute).toBeGreaterThan(botFragRules.perSoldierPerMinute.hand * 0.8);
      expect(perSoldierPerMinute).toBeLessThan(botFragRules.perSoldierPerMinute.hand * 1.6);
    }
  });

  it("keeps the sides' allowances and the two kinds apart", () => {
    const g = game(10),
      store: FragStore = {};
    while (fragAllowed(g, store, "blue", "rifle")) spendFrag(g, store, "blue", "rifle");
    expect(fragAllowed(g, store, "red", "rifle")).toBe(true);
    expect(fragAllowed(g, store, "blue", "hand")).toBe(true);
  });
});

describe("bot frag scatter", () => {
  const misses = (kind: "hand" | "rifle", range: number, aimError: number) => {
    const out: number[] = [];
    for (let tick = 0; tick < 400; tick++) {
      const aim = scatteredAim(game(1, tick), 3, { x: 0, z: 0 }, { x: range, y: 0, z: 0 }, kind, aimError);
      out.push(Math.hypot(aim.x - range, aim.z));
    }
    return out.sort((a, b) => a - b)[out.length >> 1];
  };

  it("misses by a typical share of the range, more at range and for worse aim", () => {
    const { base, share } = botFragRules.scatter.hand;
    const median = misses("hand", 20, botFragRules.regularAim);
    expect(median).toBeGreaterThan((base + share * 20) * 0.75);
    expect(median).toBeLessThan((base + share * 20) * 1.3);
    expect(misses("rifle", 60, botFragRules.regularAim)).toBeGreaterThan(misses("hand", 20, botFragRules.regularAim) * 2);
    expect(misses("hand", 20, botFragRules.regularAim * 1.35)).toBeGreaterThan(median);
  });

  it("is the same miss for the same soldier and tick", () => {
    const a = scatteredAim(game(1, 99), 4, { x: 0, z: 0 }, { x: 30, y: 1, z: 5 }, "rifle", 0.05);
    const b = scatteredAim(game(1, 99), 4, { x: 0, z: 0 }, { x: 30, y: 1, z: 5 }, "rifle", 0.05);
    expect(a).toEqual(b);
    expect(a.y).toBe(1);
  });
});
