import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { standToSeconds } from "./stand-to";
import { openingEnd, openingRules, upcomingOpeningShells } from "./opening-shelling";
import { springOffensiveMap } from "./spring-offensive-map";
import { trenchMap } from "./trench-map";
import { artilleryRules } from "./artillery";
import type { MapDefinition } from "./map";

const match = (map: MapDefinition, options: { ambient?: boolean; standTo?: number; zeroHour?: boolean } = {}) => {
  const standTo = options.standTo ?? standToSeconds(map) * 30;
  return new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
    map,
    humanPlayerIds: [0],
    teamSize: 8,
    standTo,
    ambientArtillery: options.ambient,
    zeroHour: options.zeroHour,
  });
};

// Plays the intro out and returns where the opening's shells burst.
function playIntro(g: Game) {
  const opening = g.artillery.opening!;
  const missions = new Set(Object.values(opening.mission));
  const bursts: { x: number; z: number; tick: number }[] = [];
  const until = openingEnd(g) + artilleryRules.flightTicks + 4;
  while (g.tick < until) {
    g.step(idle());
    for (const e of g.events)
      if (e.type === "artilleryImpact" && missions.has(e.mission)) bursts.push({ x: e.at.x, z: e.at.z, tick: g.tick });
  }
  return bursts;
}

describe("the opening shelling", () => {
  for (const base of battlefields)
    for (const { id, map } of battleModes(base)) {
      const backdrop = map.artillery !== false && map.id !== "training";
      it(`${backdrop ? "falls on both lines" : "stays off"} during the intro: ${map.id} ${id}`, () => {
        const g = match(map);
        if (!backdrop) {
          expect(g.artillery.opening).toBeUndefined();
          return;
        }
        const zero = !!g.offensive?.zeroHour;
        expect(g.artillery.opening?.lines).toEqual(zero ? [g.offensive!.attacker] : ["blue", "red"]);
        const placed = g.players.map((p) => ({ x: p.x, z: p.z }));
        const bursts = playIntro(g);
        expect(bursts.length).toBeGreaterThanOrEqual(zero ? 6 : 8);
        // Both sides' lines get shelled where both are.
        if (!zero) {
          const mid = (g.map.spawn.blue.x + g.map.spawn.red.x) / 2,
            blueLeft = g.map.spawn.blue.x < mid;
          // Hold the Line's handful stand too far forward to be shelled: only
          // the ground the waves come from is.
          const on = map.hold ? [g.offensive!.attacker] : (["blue", "red"] as const);
          for (const side of on) expect(bursts.some((b) => (b.x < mid === blueLeft) === (side === "blue"))).toBe(true);
        }
        // A backdrop: nobody hurt, every burst well clear of where the men stood.
        if (!zero) expect(g.players.every((p) => p.hp === 100 || p.away)).toBe(true);
        for (const b of bursts)
          for (const p of placed) expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeGreaterThan(openingRules.clearance - 6);
        // The last shells land before the match starts.
        const start = zero ? g.offensive!.zeroHour!.at : g.standTo;
        expect(Math.max(...bursts.map((b) => b.tick))).toBeLessThan(start);
        expect(g.artillery.opening).toBeUndefined();
      }, 30_000);
    }

  it("is off without the stray shells or a stand to", () => {
    expect(match(trenchMap, { ambient: false }).artillery.opening).toBeUndefined();
    expect(match(trenchMap, { standTo: 0 }).artillery.opening).toBeUndefined();
    expect(match(springOffensiveMap, { zeroHour: false, standTo: 0 }).artillery.opening).toBeUndefined();
  });

  it("tells the batteries every shell before it launches", () => {
    const g = match(trenchMap);
    const told = new Map<string, number>();
    const opening = g.artillery.opening!;
    let launched = 0;
    while (g.tick < openingEnd(g)) {
      for (const s of upcomingOpeningShells(g, 40)) if (!told.has(s.key)) told.set(s.key, g.tick);
      g.step(idle());
      for (const e of g.events) if (e.type === "artilleryLaunch" && Object.values(opening.mission).includes(e.mission)) launched++;
    }
    expect(launched).toBeGreaterThan(0);
    expect(told.size).toBe(launched);
  });

  it("follows a skipped intro and stops in time", () => {
    const g = match(trenchMap);
    for (let i = 0; i < 60; i++) g.step(idle());
    g.shortenStandTo(90);
    const bursts = playIntro(g);
    expect(Math.max(...bursts.map((b) => b.tick), 0)).toBeLessThan(g.standTo);
  });
});
