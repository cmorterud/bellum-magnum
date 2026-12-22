import { expect, it } from "vitest";
import { assaultScreen, advanceAssaults } from "./assault";
import { WorldCollision } from "./collision-world";
import { Game } from "./simulation";
import { tankChoice } from "./tank-hud";
import { advanceTanks, fieldsTanks } from "./tanks";
import { trenchMap, ypresMap } from "./trench-map";
import { springOffensiveMap } from "./spring-offensive-map";

const battle = () =>
  new Game(new WorldCollision(ypresMap), false, 9000, 1, undefined, { map: ypresMap, tanks: true, ambientArtillery: false });

it("lays an attack wave's smoke across the front of its flag, without spending the side's strike", () => {
  const g = battle();
  const flag = g.sectors.find((s) => s.id === "C")!;
  const ready = g.artillery.readyAt.blue;
  g.assaults.screen = { team: "blue", objective: "C", target: { x: flag.x - assaultScreen.short, z: flag.z }, startedAt: 1, fired: 0 };
  const seen = new Set<number>();
  for (g.tick = 1; g.tick <= assaultScreen.spreadTicks; g.tick++) {
    advanceAssaults(g);
    for (const s of g.artillery.shells) seen.add(s.id);
  }
  expect(seen.size).toBe(assaultScreen.shells);
  expect(g.artillery.shells.every((s) => s.kind === "smoke" && s.team === "blue")).toBe(true);
  const z = g.artillery.shells.map((s) => s.z);
  expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(assaultScreen.width * 0.8);
  expect(g.artillery.missions).toHaveLength(0);
  expect(g.artillery.readyAt.blue).toBe(ready);
});

it("gives only the British attack at Ypres a tank, and both sides one in domination and on the Spring Offensive", () => {
  expect((["blue", "red"] as const).map((t) => fieldsTanks(ypresMap, t))).toEqual([true, false]);
  for (const map of [trenchMap, springOffensiveMap]) expect((["blue", "red"] as const).every((t) => fieldsTanks(map, t))).toBe(true);
  expect(tankChoice(ypresMap, true)).toContain("Mark IV");
  expect(tankChoice(ypresMap, true)).not.toContain("A7V");
  const g = battle();
  for (let i = 0; i < 5; i++) advanceTanks(g);
  expect(g.tanks.list.map((t) => t.team)).toEqual(["blue"]);
});
