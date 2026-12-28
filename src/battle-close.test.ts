import { expect, it } from "vitest";
import { cheering, closeRules, closeTimes, givenUp, skipClose } from "./battle-close";
import { battleReason } from "./battle-reason";
import { loadCoopBattle } from "./coop/maps";
import { coopMapIds, coopModes, type CoopMode } from "./coop/protocol";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import type { MapDefinition } from "./map";
import type { Event } from "./sim-types";
import { Game } from "./simulation";

const battle = (map: MapDefinition, stepTicks: 0.5 | 1 = 1) => {
  const g = new Game(new WorldCollision(map), true, 20000, 12345, undefined, { map, teamSize: 8, stepTicks, tanks: true });
  g.closingTicks = closeRules.ticks;
  return g;
};
/** Played for a while, then won by a side on points or by the clock. */
function decided(g: Game, seconds: number, winner: "blue" | "red") {
  while (g.tick < seconds * 30) g.step(idle());
  g.scores[winner] = 1 + Math.max(g.scores.blue, g.scores.red);
  g.duration = 0;
  while (g.phase === "playing") g.step(idle());
}

it("plays out for twelve seconds on every map and in every mode, with nobody hurt and nothing scored", async () => {
  const played = new Set<string>();
  for (const id of coopMapIds)
    for (const wanted of coopModes) {
      const { map, mode } = await loadCoopBattle(id, wanted as CoopMode);
      if (mode === "mission" || played.has(`${id}:${mode}`)) continue;
      played.add(`${id}:${mode}`);
      const g = battle(map);
      decided(g, 12, "blue");
      const name = `${id} ${mode}`;
      expect(g.phase, name).toBe("ending");
      expect(g.close, name).toEqual({ at: g.tick, until: g.tick + 360 });
      const at = g.tick,
        before = JSON.stringify([
          g.winner,
          g.scores,
          g.players.map((p) => [p.hp, p.kills, p.deaths, p.captures]),
          g.sectors.map((s) => s.owner),
        ]);
      const events: Event[] = [];
      while (g.phase === "ending") {
        g.step({ ...idle(), fire: true, z: -1, grenade: true });
        events.push(...g.events);
      }
      expect(g.tick - at, name).toBe(360);
      expect(g.phase, name).toBe("ended");
      expect(
        JSON.stringify([g.winner, g.scores, g.players.map((p) => [p.hp, p.kills, p.deaths, p.captures]), g.sectors.map((s) => s.owner)]),
        name,
      ).toBe(before);
      expect(
        events.filter((e) => e.type === "end"),
        name,
      ).toHaveLength(1);
      expect(
        events.some((e) => e.type === "fire" && e.actor === 0),
        name,
      ).toBe(false);
      // The guns are quiet well before the end.
      expect(
        events.some((e) => e.type === "fire" && e.tick > at + closeRules.dying + 1),
        name,
      ).toBe(false);
      expect(battleReason(g).split(" ").length, `${name}: ${battleReason(g)}`).toBeLessThanOrEqual(8);
    }
  expect(played.size).toBeGreaterThan(coopMapIds.length);
}, 240_000);

it("lets a player walk, at 60 steps a second too", async () => {
  const { map } = await loadCoopBattle("trenches", "domination");
  for (const step of [1, 0.5] as const) {
    const g = battle(map, step);
    decided(g, 2, "blue");
    const p = g.players[0],
      from = { x: p.x, z: p.z };
    for (let i = 0; i < 60 / step; i++) g.step({ ...idle(), x: 1, fire: true, aim: true });
    expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeGreaterThan(0.5);
    expect(p.command.fire || p.command.aim).toBe(false);
  }
}, 60_000);

it("has the beaten give up and the winners cheer, players apart", async () => {
  const { map } = await loadCoopBattle("trenches", "domination");
  const g = battle(map);
  decided(g, 2, "red");
  while (g.tick < g.close!.at + 200) g.step(idle());
  for (const p of g.players) {
    if (p.hp <= 0 || p.downed || p.mantle || p.fall || p.tank !== undefined || p.mountedGun !== undefined) continue;
    expect(givenUp(g, p, g.tick) !== undefined, `man ${p.id}`).toBe(p.team === "blue" && p.id !== 0);
    if (p.team === "blue") expect(cheering(g, p, g.tick)).toBeUndefined();
  }
  expect(g.players.some((p) => cheering(g, p, g.tick) !== undefined)).toBe(true);
}, 60_000);

it("ends every man's fire at his own moment", () => {
  const times = Array.from({ length: 80 }, (_, id) => closeTimes(id, { at: 100, until: 460 }).stops - 100);
  expect(Math.min(...times)).toBeLessThan(6);
  expect(Math.max(...times)).toBeGreaterThan(60);
  expect(new Set(times).size).toBeGreaterThan(30);
});

it("puts a wounded player on his feet, and brings nobody back", async () => {
  const { map } = await loadCoopBattle("trenches", "domination");
  const g = battle(map);
  while (g.tick < 30) g.step(idle());
  const [p, q] = g.players;
  Object.assign(p, { hp: 12, downed: { since: g.tick, bleedUntil: g.tick + 40, bleedTicks: 40 } });
  Object.assign(q, { hp: 0, respawnAt: g.tick + 20 });
  decided(g, 1, "blue");
  expect(p.downed).toBeNull();
  while (g.phase === "ending") g.step(idle());
  expect(p.hp).toBe(closeRules.helpedUp);
  expect(q.hp).toBe(0);
}, 60_000);

it("ends early when a player on his own has seen enough, and at once where nobody watches", async () => {
  const { map } = await loadCoopBattle("trenches", "domination");
  const g = battle(map);
  decided(g, 1, "blue");
  skipClose(g);
  g.step(idle());
  expect(g.phase).toBe("ended");
  const h = battle(map);
  h.closingTicks = 0;
  decided(h, 1, "blue");
  expect(h.phase).toBe("ended");
}, 60_000);
