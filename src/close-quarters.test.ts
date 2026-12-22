import { describe, expect, it } from "vitest";
import { closeQuartersRules, foundSpots, foundWeapon, slungWeapon } from "./close-quarters";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { bodyBlocked, testYard, type MapDefinition } from "./map";
import { meleeRules } from "./melee";
import { sawmillMap } from "./sawmill-map";
import { railheadMap } from "./railhead-map";
import { Game } from "./simulation";
import { trenchMap } from "./trench-map";
import { zeppelinMap } from "./zeppelin-map";
import { armWith, layWeapon } from "./weapon-drops";

function field(teamSize = 3) {
  const map: MapDefinition = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), true, 10000, 5, undefined, { map, teamSize, ambientArtillery: false, wounds: false });
  g.commandOverride = () => idle();
  const p = g.players[0],
    enemies = g.players.filter((q) => q.team !== p.team);
  g.players.forEach((q, i) => Object.assign(q, { x: 30 + i * 2, z: 30, y: 0, protectedUntil: 0 }));
  Object.assign(p, { x: 0, z: 0, yaw: 0 });
  return { g, p, enemies };
}
const wait = (g: Game, ticks: number, c = idle()) => {
  for (let i = 0; i < ticks; i++) g.step({ ...c });
};

describe("the weapons lying by the flags", () => {
  it.each([trenchMap, sawmillMap, railheadMap, zeppelinMap])("has one near every flag of $name, on ground a man can stand on", (map) => {
    const spots = foundSpots(map);
    expect(spots.map((s) => s.id)).toEqual(map.sectors.map((s) => `found-${s.id}`));
    for (const [i, s] of spots.entries()) {
      const flag = map.sectors[i];
      expect(Math.hypot(s.x - flag.x, s.z - flag.z)).toBeLessThan(closeQuartersRules.far + 1);
      expect(Math.abs(s.y)).toBeLessThan(10);
      expect(bodyBlocked(s.x, s.z, s.y, 0.3, map)).toBe(false);
    }
    expect(new Set(spots.map((s) => s.kind)).size).toBe(Math.min(3, spots.length));
  });
  it("is back on its spot a minute after someone takes it", () => {
    const g = new Game(new WorldCollision(railheadMap), true, 10000, 5, undefined, {
      map: railheadMap,
      teamSize: 1,
      ambientArtillery: false,
    });
    g.commandOverride = () => idle();
    const waiting = () => g.weaponDrops.list.filter((d) => d.pickup?.startsWith("found-")).length;
    expect(waiting()).toBe(railheadMap.sectors.length);
    g.weaponDrops.list.shift();
    wait(g, closeQuartersRules.returnSeconds * 30 - 5);
    expect(waiting()).toBe(railheadMap.sectors.length - 1);
    wait(g, 10);
    expect(waiting()).toBe(railheadMap.sectors.length);
  });
  it("some of the bot dead had one slung", () => {
    const found = Array.from({ length: 2000 }, (_, i) => slungWeapon(i % 40, i * 7)).filter(Boolean);
    expect(found.length / 2000).toBeGreaterThan(closeQuartersRules.slung * 0.6);
    expect(found.length / 2000).toBeLessThan(closeQuartersRules.slung * 1.5);
    expect(new Set(found).size).toBe(3);
  });
});

describe("the trench gun", () => {
  const shootAt = (distance: number) => {
    const { g, p, enemies } = field();
    armWith(g, p, foundWeapon("shotgun"));
    wait(g, 20);
    Object.assign(enemies[0], { x: 0, z: -distance });
    g.step({ ...idle(), fire: true, aim: true, firstPerson: true });
    const flying = g.projectiles.length;
    wait(g, 10);
    return { g, p, enemy: enemies[0], flying };
  };
  it("throws nine pellets for one shell, and one shot reported", () => {
    const { p, flying, g } = shootAt(40);
    expect(flying).toBe(9);
    expect(p.ammo).toBe(5);
    expect(g.events.filter((e) => e.type === "fire").length).toBeLessThanOrEqual(1);
  });
  it("kills in one shot across a trench bay and not across open ground", () => {
    expect(shootAt(5).enemy.hp).toBe(0);
    expect(shootAt(30).enemy.hp).toBeGreaterThan(60);
  });
  it("goes on firing with each stroke of the pump while the trigger is held", () => {
    const { g, p } = field();
    armWith(g, p, foundWeapon("shotgun"));
    wait(g, 20);
    wait(g, 50, { ...idle(), fire: true });
    expect(p.ammo).toBe(3);
  });
  it("loads a shell at a time, and the trigger breaks off the loading", () => {
    const { g, p } = field();
    armWith(g, p, { ...foundWeapon("shotgun"), ammo: 1 });
    wait(g, 20);
    g.step({ ...idle(), reload: true });
    wait(g, 32);
    expect(p.ammo).toBe(3);
    expect(p.reloadAt).toBeGreaterThan(0);
    g.step({ ...idle(), fire: true });
    expect(p.ammo).toBe(2);
    expect(p.reloadAt).toBe(0);
    g.step({ ...idle(), reload: true });
    wait(g, 90);
    expect([p.ammo, p.reserve, p.reloadAt]).toEqual([6, 18, 0]);
  });
});

it("the MP 18 empties itself while the trigger is held", () => {
  const { g, p } = field();
  armWith(g, p, foundWeapon("smg"));
  wait(g, 20);
  wait(g, 41, { ...idle(), fire: true });
  expect(p.ammo).toBe(32 - 11);
});

describe("the trench club", () => {
  it("is taken up beside the rifle, not instead of it, and only once", () => {
    const { g, p } = field();
    const rifle = p.weaponId;
    g.weaponDrops.list = [];
    for (let i = 0; i < 2; i++) layWeapon(g, foundWeapon("club"), { x: 0.4, y: 0, z: 0 }, 0, { team: "blue" });
    g.step({ ...idle(), interact: true });
    expect(p.club).toBe(true);
    expect(p.weaponId).toBe(rifle);
    expect(g.weaponDrops.list).toHaveLength(1);
    g.step(idle());
    g.step({ ...idle(), interact: true });
    expect(g.weaponDrops.list).toHaveLength(1);
  });
  it("fells everyone in its sweep, past a comrade", () => {
    const { g, p, enemies } = field();
    p.club = true;
    const comrade = g.players.find((q) => q !== p && q.team === p.team)!;
    Object.assign(comrade, { x: 0, z: -1 });
    // Facing him: a man with his back turned gets the knife (src/kick.test.ts).
    Object.assign(enemies[0], { x: -0.7, z: -1.3, yaw: Math.PI });
    Object.assign(enemies[1], { x: 0.4, z: -1.3, yaw: Math.PI });
    g.step({ ...idle(), melee: true });
    expect(p.melee?.kind).toBe("club");
    wait(g, meleeRules.club.windup + 1);
    expect([enemies[0].hp, enemies[1].hp]).toEqual([0, 0]);
    expect(comrade.hp).toBe(100);
  });
  it("falls with the man who carried it", () => {
    const { g, p } = field();
    g.weaponDrops.list = [];
    p.club = true;
    g.damage(p, 1000, 1, "red", { kind: "bullet", weapon: "test" });
    expect(p.club).toBeUndefined();
    expect(g.weaponDrops.list.map((d) => d.weapon.id)).toContain("Trench club");
    g.respawn(p);
    expect(p.club).toBeUndefined();
  });
});
