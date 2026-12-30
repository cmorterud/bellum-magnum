import { expect, test } from "vitest";
import { gunCarRules } from "./bot-gun-car";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { gunCarsOffered, takesGunCars, withGunCars } from "./gun-cars";
import { dist, groundHeight } from "./map";
import { dominationMap } from "./offensive";
import { carGround, shedAt } from "./sidecar";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";
import { planTankRoute } from "./tank-routes";

const field = withGunCars(springOffensiveMap),
  sides = ["blue", "red"] as const;
const battle = (humanPlayerIds: number[] = []) =>
  new Game(new WorldCollision(field), true, 480 * 30, 7, undefined, {
    map: field,
    teamSize: 12,
    humanPlayerIds,
    ambientArtillery: false,
    zeroHour: false,
  });

test("players get no gun car while it is on trial, and the battlefield they play is as it was", () => {
  expect(gunCarsOffered).toBe(false);
  expect(springOffensiveMap.motorcycles).toBeUndefined();
  expect(field.terrain!.ramps.length).toBe(springOffensiveMap.terrain!.ramps.length + 2);
  // The slopes are the trial's alone.
  expect(groundHeight(52.4, 62, field)).toBeLessThan(groundHeight(52.4, 62, springOffensiveMap) - 0.3);
  // Only the attack has them.
  expect(takesGunCars(springOffensiveMap)).toBe(true);
  expect(takesGunCars(dominationMap(springOffensiveMap))).toBe(false);
});

test("from every post a car can stand and drive to every flag of its phase", () => {
  const g = battle();
  for (const [i, phase] of springOffensiveMap.offensive!.phases.entries()) {
    g.offensive!.phase = i;
    for (const shed of [0, 1]) {
      const at = shedAt(g, shed);
      expect(carGround(g, at.x, at.z, at.yaw, gunCarRules.spare)).toBe(true);
      for (const id of phase.flags) {
        const flag = field.sectors.find((s) => s.id === id)!,
          fits = (x: number, z: number, yaw: number) => carGround(g, x, z, yaw, gunCarRules.spare);
        expect(
          dist(at, flag) < gunCarRules.stand || planTankRoute(g.sidecars, at, flag, 0, fits, gunCarRules.stand).complete,
          `${at.team} to ${id}`,
        ).toBe(true);
      }
    }
  }
}, 120_000);

test("bots take the car, a man at the wheel and one at the gun at least, drive it to an open flag and let the passenger off", () => {
  const g = battle(),
    crewed = () => g.sidecars.list.map((b) => b.seats.driver !== undefined && b.seats.gunner !== undefined),
    covering = new Set<string>();
  for (let i = 0; i < 60; i++) g.step(idle());
  expect(crewed()).toEqual([true, true]);
  // Nobody is hit, so that what is tested is the driving.
  for (let i = 0; i < 60 * 30 && covering.size < 2; i++) {
    for (const p of g.players) p.hp = Math.max(p.hp, 100);
    for (const b of g.sidecars.list) b.hp = 240;
    g.step(idle());
    for (const b of g.sidecars.list) {
      const driver = b.seats.driver === undefined ? undefined : g.players[b.seats.driver];
      if (driver?.mode.startsWith("Covering") && b.seats.pillion === undefined && b.seats.gunner !== undefined) covering.add(b.team);
    }
  }
  expect([...covering].sort()).toEqual([...sides]);
}, 120_000);

test("a player's side leaves the car to him at first", () => {
  const g = battle([0]),
    mine = () => g.sidecars.list.find((b) => b.team === g.players[0].team)!;
  for (let i = 0; i < gunCarRules.playersTicks - 30; i++) g.step(idle());
  expect(Object.keys(mine().seats)).toEqual([]);
});
