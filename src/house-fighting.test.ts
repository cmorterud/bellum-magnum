import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { flagContains } from "./domination";
import { houseRules, houseToClear, roomPost, streetOpenness, wayCost } from "./house-fighting";
import { dist, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { pathfind } from "./navigation";
import { Game } from "./simulation";
import { reportContact, squadOf } from "./squads";
import { railheadMap } from "./railhead-map";
import { planVillageMove } from "./village-tactics";
import { villageMap } from "./village-map";

const battle = (map: MapDefinition = villageMap) =>
  new Game(new WorldCollision(map), true, 3600, 12345, undefined, { map, humanPlayerIds: [], ambientArtillery: false });

it("knows the street from the yard and the house", () => {
  expect(streetOpenness(villageMap, -10, 0)).toBe(1);
  expect(streetOpenness(villageMap, -12, -22)).toBeCloseTo(houseRules.yard);
  const house = villageMap.buildings!.find((b) => b.id === "clerc-1-n-1")!;
  expect(streetOpenness(villageMap, house.x, house.z)).toBe(0);
});

it("sends most men through the houses and yards and leaves one in four to the street", { timeout: 30_000 }, () => {
  const g = battle(),
    from = { x: 47, z: -5 },
    to = { x: -31, z: -5 };
  const inStreet = (route: Vec[]) => {
    let street = 0,
      last: Vec = from;
    for (const p of route) {
      const steps = Math.max(1, Math.ceil(dist(last, p)));
      for (let i = 0; i < steps; i++)
        street +=
          (dist(last, p) / steps) *
          +(streetOpenness(g.map, last.x + ((p.x - last.x) * (i + 0.5)) / steps, last.z + ((p.z - last.z) * (i + 0.5)) / steps) === 1);
      last = p;
    }
    return street;
  };
  const soldier = (n: number) => g.players.find((p) => p.team === "red" && p.teamIndex === n)!;
  expect(wayCost(g, soldier(4))).toBeUndefined();
  const straight = pathfind(from, to, g.map),
    covered = pathfind(from, to, g.map, false, wayCost(g, soldier(5)));
  expect(covered.length).toBeGreaterThan(0);
  expect(inStreet(covered)).toBeLessThan(inStreet(straight) * 0.85);
  // Other battlefields keep their routes: Railhead has no streets like these, and no wire.
  const railhead = battle(railheadMap);
  expect(wayCost(railhead, railhead.players[5])).toBeUndefined();
});

it("sends two men of a squad into the house where an enemy was seen, and no more", () => {
  const g = battle(),
    house = g.map.buildings!.find((b) => b.id === "clerc-1-s-1")!,
    enemy = g.players.find((p) => p.team === "blue")!,
    seen = g.players.find((p) => p.team === "red" && p.weapon !== "machineGun")!,
    squad = g.players.filter((p) => squadOf(g, p) === squadOf(g, seen));
  Object.assign(enemy, { x: house.x + 0.5, z: house.z + 2.6, y: house.baseY + 0.02 });
  // On the street before the house.
  squad.forEach((p, i) => Object.assign(p, { x: house.x - 6 + i * 1.5, z: house.z + 9, y: house.baseY, objective: 2 }));
  reportContact(g, seen, enemy);
  expect(houseToClear(g, seen)?.building).toBe(house.id);
  g.tick += houseRules.ask;
  for (const p of squad) {
    g.tick++;
    planVillageMove(g, p, (a, b) => pathfind(a, b, g.map));
  }
  const clearing = squad.filter((p) => p.villagePlan?.clears === house.id);
  expect(clearing.length).toBe(houseRules.clearing);
  for (const p of clearing) {
    const { goal } = p.villagePlan!;
    expect(Math.abs(goal.x - house.x) < house.w / 2 && Math.abs(goal.z - house.z) < house.d / 2).toBe(true);
  }
  // The enemy upstairs is gone after upstairs.
  expect(roomPost(g, house.id, { x: house.x, y: house.baseY + 5, z: house.z })?.y).toBeGreaterThan(house.baseY + 3);
});

it("holds a hall's flag from its gallery and its far corner, but not through the wall", () => {
  const g = battle(),
    church = g.sectors.find((s) => s.name === "Church")!,
    hall = g.map.buildings!.find((b) => b.id === "church")!;
  const at = (x: number, z: number, y: number) => flagContains(g, { x: hall.x + x, z: hall.z + z, y: hall.baseY + y }, church);
  expect(at(6, 8.8, 0.02)).toBe(true);
  expect(at(2, -8, 3.4)).toBe(true);
  expect(at(hall.w / 2 + 0.6, 0, 0)).toBe(false);
  expect(at(0, 0, 9)).toBe(false);
});
