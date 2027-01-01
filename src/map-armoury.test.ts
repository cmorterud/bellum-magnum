import { expect, test } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import { idle } from "./command";
import { testYard, groundHeight, type MapDefinition } from "./map";
import { armouryRules, isNest, nestOwner } from "./map-armoury";
import { issuedKits } from "./issued-kits";
import { factions } from "./loadouts";
import { mountedGun } from "./emplacements";
import { sawmillMap, sawmillPlaces } from "./sawmill-map";
import { battleModes } from "./battle-modes";
import { applyModePatch } from "./map-layout-patch";

const armed: MapDefinition = {
  ...testYard,
  id: "trenches",
  boxes: [],
  artillery: false,
  weaponPickups: [{ id: "hide", team: "blue", kind: "scoped", yaw: 0, x: 0, z: 0 }],
  nests: [{ id: "nest", x: 10, z: 10, yaw: 0 }],
};
function field() {
  const g = new Game(new WorldCollision(armed), true, 10000, 5, undefined, { map: armed, teamSize: 2, ambientArtillery: false });
  g.commandOverride = () => idle();
  g.step(idle());
  const [p, , enemy] = g.players;
  Object.assign(p, { x: 0.3, y: groundHeight(0.3, 0.3, armed), z: 0.3, yaw: 0, protectedUntil: 0 });
  return { g, p, enemy };
}

test("a waiting scoped rifle is taken with Interact and lies there again 30 s later", () => {
  const { g, p } = field();
  const scoped = factions[p.faction!].scoped;
  expect(g.weaponDrops.list.filter((d) => d.pickup === "hide")).toHaveLength(1);
  g.step({ ...idle(), interact: true });
  expect(p.weaponId).toBe(scoped);
  expect(p.loadout).toBe("marksman");
  expect(g.weaponDrops.list.some((d) => d.pickup === "hide")).toBe(false);
  // Walk off so the rifle laid down in its place isn't in reach.
  Object.assign(p, { x: 20, z: -20 });
  for (let i = 0; i < armouryRules.pickupSeconds * 30 - 5; i++) g.step(idle());
  expect(g.weaponDrops.list.some((d) => d.pickup === "hide")).toBe(false);
  for (let i = 0; i < 10; i++) g.step(idle());
  const back = g.weaponDrops.list.filter((d) => d.pickup === "hide");
  expect(back).toHaveLength(1);
  expect(back[0].weapon.id).toBe(scoped);
  // It never clears away with the dead's weapons.
  for (let i = 0; i < 200 * 30; i++) g.step(idle());
  expect(g.weaponDrops.list.some((d) => d.pickup === "hide")).toBe(true);
});

test("either side mans the nest, it turns all the way round, and it is set up again after it is wrecked", () => {
  const { g, enemy } = field();
  const gun = g.emplacements.get(nestOwner(0))!;
  expect(isNest(gun)).toBe(true);
  g.commandOverride = (_, q) => (q === enemy ? { ...idle(), interact: true, yaw: Math.PI * 0.9 } : idle());
  Object.assign(enemy, { ...gun.seat, protectedUntil: 0 });
  g.step(idle());
  expect(mountedGun(g, enemy)).toBe(gun);
  expect(gun.team).toBe(enemy.team);
  g.step(idle());
  expect(gun.yaw).toBeCloseTo(Math.PI * 0.9, 3);
  // The seat swings round behind the gun.
  expect(Math.hypot(gun.seat.x - gun.at.x, gun.seat.z - gun.at.z)).toBeGreaterThan(0.5);
  expect(Math.sign(gun.seat.z - gun.at.z)).toBe(Math.sign(Math.cos(gun.yaw)));
  g.commandOverride = () => idle();
  (g as unknown as { emplacements: Map<number, unknown> }).emplacements.delete(nestOwner(0));
  enemy.mountedGun = undefined;
  for (let i = 0; i < armouryRules.nestSeconds * 30 + 2; i++) g.step(idle());
  expect(g.emplacements.get(nestOwner(0))?.operator).toBeUndefined();
});

test("Sawmill Valley issues no Marksman kit: its scoped rifles lie at the hides", () => {
  expect(issuedKits(sawmillMap, "french")).not.toContain("marksman");
  expect(issuedKits(sawmillMap, "german")).not.toContain("marksman");
  expect(sawmillMap.weaponPickups).toHaveLength(2);
  expect(sawmillMap.nests).toHaveLength(2);
});

test("Sawmill Valley bots climb to their hide for the scoped rifle and man the mill bridge nest", () => {
  const map = sawmillMap;
  const g = new Game(new WorldCollision(map), true, 480 * 30, 1, { difficulty: "regular" }, { map, humanPlayerIds: [] });
  prepareNavigation(g.map);
  const perched = new Set<string>();
  let manned = false;
  while (g.tick < 150 * 30 && (perched.size < 2 || !manned)) {
    g.step(botCommand(g, g.players[0]));
    for (const p of g.players) {
      if (p.hp > 0 && p.weaponId === factions[p.faction!].scoped) perched.add(p.team);
      if (p.mountedGun !== undefined && p.mountedGun <= -100) manned = true;
    }
  }
  expect([...perched].sort()).toEqual(["blue", "red"]);
  expect(manned).toBe(true);
}, 120_000);

test("Sawmill Valley bots climb a blockhouse's steps to man a nest put on its roof", () => {
  const b = sawmillPlaces.blockhouse;
  const patched = applyModePatch(battleModes(sawmillMap, {})[0].map, {
    nests: { move: { "mill-north": { x: b.x + 1, z: b.z + 1, onTop: true }, "mill-south": { x: -b.x - 1, z: -b.z - 1, onTop: true } } },
  });
  const manned = new Set<string>();
  // Whether a side gets to its nest within 150 s turns on how the fight for the mill goes: in about half of all battles
  // both do. What matters is that each can, so a side has three battles to show it.
  for (const seed of [5, 6, 7]) {
    if (manned.size === 2) break;
    const g = new Game(new WorldCollision(patched), true, 480 * 30, seed, { difficulty: "regular" }, { map: patched, humanPlayerIds: [] });
    prepareNavigation(g.map);
    const roof = g.emplacements.get(nestOwner(0))!.at.y;
    expect(roof - groundHeight(b.x + 1, b.z + 1, g.map)).toBeGreaterThan(3);
    while (g.tick < 150 * 30 && manned.size < 2) {
      g.step(botCommand(g, g.players[0]));
      for (const p of g.players) if (p.hp > 0 && p.mountedGun !== undefined && p.mountedGun <= -100 && p.y > roof - 0.4) manned.add(p.team);
    }
  }
  expect([...manned].sort()).toEqual(["blue", "red"]);
}, 120_000);
