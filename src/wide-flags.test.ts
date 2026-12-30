import { expect, test } from "vitest";
import { botCommand } from "./bot-brain";
import { gunCarRules } from "./bot-gun-car";
import { WorldCollision } from "./collision-world";
import { ctfMap } from "./ctf";
import { withGunCars } from "./gun-cars";
import { blocked, dist, groundHeight } from "./map";
import { routesJoin } from "./navigation";
import { dominationMap, phaseSpawn, teamSpawn } from "./offensive";
import { ordersMap } from "./orders";
import { carGround, shedAt } from "./sidecar";
import { Game } from "./simulation";
import { springOffensiveMap, wideSpringOffensiveMap as wide } from "./spring-offensive-map";
import { planTankRoute } from "./tank-routes";
import { trenchMap } from "./ypres-map";
import { wideFlagsOf, wideFlagsOffered } from "./wide-flags";

const phases = wide.offensive!.phases,
  flag = (id: string, map = wide) => map.sectors.find((s) => s.id === id)!,
  // Neighbours across the front, phase by phase.
  gaps = (map: typeof wide) =>
    phases.flatMap(({ flags: [a, b, c] }) => [dist(flag(a, map), flag(b, map)), dist(flag(b, map), flag(c, map))]);

test("players keep today's flags while the others are on trial", () => {
  expect(wideFlagsOffered).toBe(false);
  expect(wideFlagsOf(springOffensiveMap)).toBe(wide);
  expect(wideFlagsOf(trenchMap)).toBeUndefined();
  expect(Math.max(...gaps(springOffensiveMap))).toBeLessThan(56);
});

test("a longer field, with every flag a good way from its neighbours and clear of the edge", () => {
  expect(wide.playArea).toEqual({ ...springOffensiveMap.playArea, width: 352 });
  expect(wide.sectors.map((s) => [s.id, s.name])).toEqual(springOffensiveMap.sectors.map((s) => [s.id, s.name]));
  expect(Math.min(...gaps(wide))).toBeGreaterThan(60);
  for (const s of wide.sectors) expect(Math.abs(s.z), s.id).toBeLessThan(wide.playArea!.depth / 2 - 16);
});

test("in every mode each flag has room to stand and a way to it from where both sides come back", () => {
  const field = [wide, dominationMap(wide), ordersMap(dominationMap(wide)), ctfMap(wide)];
  for (const map of field) {
    const flags = map === field[3] ? map.ctfLayout!.pickups : map.sectors,
      starts = map.offensive ? phases.flatMap((_, i) => [phaseSpawn(map, i, "blue"), phaseSpawn(map, i, "red")]) : Object.values(map.spawn);
    for (const f of flags) expect(blocked(f.x, f.z, 0.4, map), f.name).toBe(false);
    for (const at of starts) expect(routesJoin(at, flags, map), `${at.x},${at.z}`).toBe(true);
  }
}, 120_000);

test("the machine-gun cars on trial reach every flag from their posts here too", () => {
  const map = withGunCars(wide),
    g = new Game(new WorldCollision(map), true, 480 * 30, 7, undefined, {
      map,
      teamSize: 12,
      humanPlayerIds: [],
      ambientArtillery: false,
      zeroHour: false,
    }),
    fits = (x: number, z: number, yaw: number) => carGround(g, x, z, yaw, gunCarRules.spare);
  for (const [i, phase] of phases.entries()) {
    g.offensive!.phase = i;
    for (const shed of [0, 1]) {
      const at = shedAt(g, shed);
      expect(fits(at.x, at.z, at.yaw), `${at.team} ${i}`).toBe(true);
      for (const id of phase.flags)
        expect(
          dist(at, flag(id)) < gunCarRules.stand || planTankRoute(g.sidecars, at, flag(id), 0, fits, gunCarRules.stand).complete,
          `${at.team} to ${id}`,
        ).toBe(true);
    }
  }
}, 120_000);

test("the attack starts in the support trench, and is up at its jump-off trench by the whistle", () => {
  const g = new Game(new WorldCollision(wide), true, 480 * 30, 3, undefined, { map: wide, teamSize: 20, humanPlayerIds: [], tanks: false }),
    red = g.players.filter((p) => p.team === "red"),
    { formUp, phases } = wide.offensive!,
    first = phases[0].spawn!.red!.x;
  for (const p of red) {
    expect(Math.abs(p.x - formUp!.x), String(p.teamIndex)).toBeLessThan(6);
    expect(groundHeight(p.x, p.z, wide), String(p.teamIndex)).toBeLessThan(1);
  }
  while (g.tick < g.offensive!.zeroHour!.at) g.step(botCommand(g, g.players[0]));
  const up = red.filter((p) => p.hp > 0 && p.x < first + 12);
  expect(up.length).toBeGreaterThan(red.length * 0.8);
  // From then on they come back at their usual place.
  g.step(botCommand(g, g.players[0]));
  expect(teamSpawn(g, "red")).toEqual(phases[0].spawn!.red);
}, 120_000);
