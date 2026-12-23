import { expect, it } from "vitest";
import { villageOffensiveMap } from "./village-map";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import { idle } from "./command";
import { changingStance } from "./crouch";
import { columnRules } from "./grey-columns";

it("Mons: at the whistle the German attack marches in close-order columns, then shakes out", { timeout: 240_000 }, () => {
  const map = villageOffensiveMap;
  const g = new Game(new WorldCollision(map), true, 900 * 30, 12345, { difficulty: "regular" }, { map, humanPlayerIds: [] });
  prepareNavigation(g.map);
  const z = g.offensive!.zeroHour!;
  const step = (until: number) => {
    while (g.tick < until) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  };
  step(z.at + 6 * 30);
  const columns = z.columns!;
  expect(columns.columns.length).toBeGreaterThanOrEqual(5);
  expect(columns.columns.every((c) => c.length <= columnRules.size)).toBe(true);
  const attackers = g.players.filter((p) => p.team === "red" && p.hp > 0);
  const marching = attackers.filter((p) => p.mode === "Marching in column" || p.mode === "Advancing in column");
  expect(marching.length / attackers.length).toBeGreaterThan(0.5);
  // Close order: followers within a few ranks of their leader, nobody crouched.
  const gaps = marching
    .filter((p) => p.mode === "Marching in column")
    .map((p) => {
      const place = columns.places.get(p.id)!,
        leader = g.players[place.leader];
      return Math.hypot(p.x - leader.x, p.z - leader.z);
    });
  expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeLessThan(9);
  // (A medic who has just left a wounded man may still be getting up.)
  expect(marching.some((p) => (p.crouched || p.prone) && !changingStance(p, g.tick))).toBe(false);
  // Every column has shaken out once the time is up.
  step(columns.until + 30);
  expect(g.players.some((p) => p.mode === "Marching in column" || p.mode === "Advancing in column")).toBe(false);
});
