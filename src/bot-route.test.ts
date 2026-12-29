import { expect, test } from "vitest";
import { dropRoute, keepRouteTicks, routeTo, villageRoute } from "./bot-route";
import { gallipoliMap } from "./gallipoli-map";
import { prepareNavigation } from "./navigation";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";

function battle(pace: number) {
  prepareNavigation(gallipoliMap);
  const g = new Game(new WorldCollision(gallipoliMap), true, 480 * 30, 7, undefined, { map: gallipoliMap, teamSize: 8 });
  g.scheduler.pace = pace;
  const p = g.players.find((q) => q.id > 0)!,
    far = [...g.sectors].sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))[0],
    goal = { x: far.x, z: far.z };
  p.path = routeTo(g, p, goal);
  expect(p.path.length).toBeGreaterThan(2);
  return { g, p, goal };
}

test("in an online room a bot keeps its route to a goal that stays, for a few seconds", () => {
  const { g, p, goal } = battle(0.25);
  const first = p.path;
  g.tick += 30;
  expect(routeTo(g, p, goal)).toBe(first);
  g.tick += keepRouteTicks;
  expect(routeTo(g, p, goal)).not.toBe(first);
});

test("it asks again when its goal moves or something took it off its route", () => {
  const { g, p, goal } = battle(0.25);
  const first = p.path;
  expect(routeTo(g, p, { x: goal.x + 2, z: goal.z })).not.toBe(first);
  const second = (p.path = routeTo(g, p, goal));
  p.path = [{ x: p.x + 1, z: p.z }];
  expect(routeTo(g, p, goal)).not.toBe(second);
});

test("stopped for a moment it takes the same route up again, but not one it got stuck on", () => {
  const { g, p, goal } = battle(0.25);
  const first = p.path;
  p.path = [];
  expect(routeTo(g, p, goal)).toBe(first);
  dropRoute(p);
  expect(routeTo(g, p, goal)).not.toBe(first);
});

test("a solo battle asks every time, as before", () => {
  const { g, p, goal } = battle(1);
  expect(routeTo(g, p, goal)).not.toBe(p.path);
});

test("a village move keeps its own way to a post, and searches afresh from anywhere else", () => {
  const { g, p, goal } = battle(0.25);
  const first = p.path;
  p.path = [];
  expect(villageRoute(g, p)(p, goal)).toBe(first);
  expect(villageRoute(g, p)({ x: p.x, z: p.z }, goal)).not.toBe(first);
});
