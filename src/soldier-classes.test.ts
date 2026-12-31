import { expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { testYard, type MapDefinition } from "./map";
import { canNotice } from "./awareness";
import { classDress } from "./class-dress";
import { classKitLook } from "./class-kit-look";
import { cloakPatch } from "./cloak-look";
import { classOf, classRules, grenadesFor, markRules, markedFor, soldierClassIds } from "./soldier-classes";
import { loadoutIds } from "./loadouts";
import { weaponStats } from "./weapon-stats";
import { soldierSnapshot, decodeSoldier } from "./coop/soldier-snapshot";

const map: MapDefinition = {
  ...testYard,
  scoring: "eliminations",
  boxes: [],
  spawn: { blue: { x: 0, z: 0 }, red: { x: 60, z: 0 } },
};
function scene() {
  const world = new WorldCollision(map);
  return new Game({ ray: (a, b) => world.ray(a, b), move: (p) => p }, true, 600, 12345, undefined, { wounds: false, map, teamSize: 3 });
}

it("puts every kit in a class, and each class carries its own grenades and wears its own kit", () => {
  for (const id of loadoutIds) expect(soldierClassIds).toContain(classOf({ loadout: id }));
  expect(grenadesFor("rifleman")).toBeGreaterThan(grenadesFor("support"));
  expect(grenadesFor("marksman")).toBe(1);
  expect(grenadesFor("mortar")).toBe(1);
  const names = soldierClassIds.map((c) =>
    classKitLook(c, "british", false)
      .map((part) => part.name)
      .join(),
  );
  expect(new Set(names).size).toBe(soldierClassIds.length);
  for (const c of soldierClassIds) expect(classRules[c].name).toBeTruthy();
  expect(classKitLook("sniper", "german", false).some((part) => part.name === "sniper sacking hood")).toBe(true);
});

it("dresses each class so that he is told apart from behind, and never in a side's colour", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
    apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  const own = soldierClassIds.filter((c) => classDress[c].cloak);
  expect(own).toEqual(soldierClassIds.filter((c) => c !== "rifleman"));
  for (const [i, a] of own.entries()) {
    for (const side of Object.values(cloakPatch)) expect(apart(classDress[a].cloak!, side), a).toBeGreaterThan(45);
    for (const b of own.slice(i + 1)) {
      const [x, y] = [classDress[a], classDress[b]];
      expect(apart(x.cloak!, y.cloak!) + 150 * Math.abs(x.length - y.length), `${a} and ${b}`).toBeGreaterThan(60);
    }
  }
});

it("marks a man a sniper wounds for the sniper's side: their bots notice him anywhere, and the mark goes to co-op pages", () => {
  const g = scene();
  const sniper = g.players.find((p) => p.team === "blue")!,
    mate = g.players.find((p) => p.team === "blue" && p !== sniper)!,
    enemy = g.players.find((p) => p.team === "red")!;
  const scope = weaponStats.find((w) => w.role === "scoped")!.name,
    rifle = weaponStats.find((w) => w.role === "rifle")!.name;
  // The mate looks the other way, out of earshot of any shot.
  Object.assign(mate, { x: 0, z: 0, yaw: Math.PI });
  Object.assign(enemy, { x: 0, z: -50, hp: 100, lastShotAt: -1000 });
  expect(canNotice(g, mate, enemy)).toBe(false);

  g.damage(enemy, 10, sniper.id, "blue", { kind: "bullet", weapon: rifle });
  expect(enemy.marked ?? null).toBeNull();
  g.damage(enemy, 10, sniper.id, "blue", { kind: "bullet", weapon: scope });
  expect(markedFor(enemy, "blue", g.tick)).toBe(true);
  expect(markedFor(enemy, "red", g.tick)).toBe(false);
  expect(canNotice(g, mate, enemy)).toBe(true);

  const decoded = decodeSoldier(soldierSnapshot(enemy, g.tick));
  expect(decoded.marked).toEqual(enemy.marked);
  expect(markedFor(enemy, "blue", g.tick + markRules.ticks)).toBe(false);
  expect(decodeSoldier(soldierSnapshot(enemy, g.tick + markRules.ticks)).marked).toBeNull();
});
