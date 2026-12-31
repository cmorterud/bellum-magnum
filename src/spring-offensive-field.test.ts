import { expect, test } from "vitest";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { ctfMap } from "./ctf";
import { blocked, dist, groundHeight } from "./map";
import { routesJoin } from "./navigation";
import { dominationMap, phaseSpawn, teamSpawn } from "./offensive";
import { ordersMap } from "./orders";
import { Game } from "./simulation";
import { springOffensiveMap as field } from "./spring-offensive-map";

const phases = field.offensive!.phases,
  flag = (id: string) => field.sectors.find((s) => s.id === id)!;

test("every flag stands a good way from its neighbours and clear of the edge", () => {
  // Neighbours across the front, phase by phase.
  for (const [a, b, c] of phases.map((p) => p.flags)) {
    expect(dist(flag(a), flag(b)), a + b).toBeGreaterThan(60);
    expect(dist(flag(b), flag(c)), b + c).toBeGreaterThan(60);
  }
  for (const s of field.sectors) expect(Math.abs(s.z), s.id).toBeLessThan(field.playArea!.depth / 2 - 16);
});

test("in every mode each flag has room to stand and a way to it from where both sides come back", () => {
  const laid = [field, dominationMap(field), ordersMap(dominationMap(field)), ctfMap(field)];
  for (const map of laid) {
    const flags = map === laid[3] ? map.ctfLayout!.pickups : map.sectors,
      starts = map.offensive ? phases.flatMap((_, i) => [phaseSpawn(map, i, "blue"), phaseSpawn(map, i, "red")]) : Object.values(map.spawn);
    for (const f of flags) expect(blocked(f.x, f.z, 0.4, map), f.name).toBe(false);
    for (const at of starts) expect(routesJoin(at, flags, map), `${at.x},${at.z}`).toBe(true);
  }
}, 120_000);

test("the attack starts in the support trench, and is up at its jump-off trench by the whistle", () => {
  const g = new Game(new WorldCollision(field), true, 480 * 30, 3, undefined, {
      map: field,
      teamSize: 20,
      humanPlayerIds: [],
      tanks: false,
    }),
    red = g.players.filter((p) => p.team === "red"),
    { formUp, phases } = field.offensive!,
    first = phases[0].spawn!.red!.x;
  for (const p of red) {
    expect(Math.abs(p.x - formUp!.x), String(p.teamIndex)).toBeLessThan(6);
    expect(groundHeight(p.x, p.z, field), String(p.teamIndex)).toBeLessThan(1);
  }
  while (g.tick < g.offensive!.zeroHour!.at) g.step(botCommand(g, g.players[0]));
  const up = red.filter((p) => p.hp > 0 && p.x < first + 12);
  expect(up.length).toBeGreaterThan(red.length * 0.8);
  // From then on they come back at their usual place.
  g.step(botCommand(g, g.players[0]));
  expect(teamSpawn(g, "red")).toEqual(phases[0].spawn!.red);
}, 120_000);
