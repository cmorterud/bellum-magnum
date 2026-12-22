// Building between waves in Hold the Line: what each thing costs and where it
// may stand, that it does its job, and that the enemy can break it.
import { expect, test, vi } from "vitest";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile } from "./destruction";
import { holdMap, holdRules } from "./hold-line";
import { build, isWorkGun, storesOf, storesShare, workRules, workSite, workStands, type WorkKind } from "./hold-works";
import { bodyBlocked, groundHeight } from "./map";
import { withLayoutPatch } from "./map-layout-patch";
import { Game } from "./simulation";

vi.setConfig({ testTimeout: 60000 });

const field = battlefields.find((m) => m.id === "spring-offensive")!;
function battle(players = 1) {
  const map = holdMap(withLayoutPatch(field));
  const humanPlayerIds = Array.from({ length: players }, (_, i) => i);
  const g = new Game(new WorldCollision(map), true, 100000, 5, undefined, { map, humanPlayerIds, humanTeam: "blue" });
  g.stepPlayers(new Map());
  return g;
}
/** Puts the player on open ground in front of his flag, facing the enemy, with something to build. */
function ready(g: Game, kind: WorkKind) {
  const p = g.localPlayer,
    flag = g.sectors[g.offensive!.phases[0][0]],
    on = Math.sign(g.map.spawn[g.offensive!.attacker].x - g.map.spawn[p.team].x),
    yaw = (on * Math.PI) / 2;
  for (let ahead = 6; ahead < 16; ahead++)
    for (let dz = -20; dz <= 20; dz += 2) {
      const at = { x: flag.x + on * ahead, z: flag.z + dz };
      Object.assign(p, at, { y: groundHeight(at.x, at.z, g.map), prone: false, crouched: false });
      const order = { kind, x: at.x + on * 2.5, z: at.z, yaw };
      if (!workSite(g, p, order).reason) return order;
    }
  throw new Error("nowhere to build");
}

test("players start with stores and are brought more after a wave", () => {
  const g = battle();
  expect(storesOf(g, 0)).toBe(workRules.start);
  g.hold!.until = g.tick;
  for (let i = 0; i < 40; i++) g.stepPlayers(new Map());
  for (const p of g.players) if (p.team === g.offensive!.attacker) p.hp = 0;
  g.hold!.toCome = 0;
  g.stepPlayers(new Map());
  expect(g.hold).toMatchObject({ wave: 2, phase: "build" });
  expect(storesOf(g, 0)).toBe(workRules.start + workRules.perWave);
  // More players have more between them, and less each.
  expect(storesShare(90, 4)).toBeLessThan(90);
  expect(storesShare(90, 4) * 4).toBeGreaterThan(90);
});

test("sandbags stop a man, cost stores and break under a shell", () => {
  const g = battle(),
    order = ready(g, "sandbags");
  expect(build(g, g.localPlayer, order)).toBe(true);
  expect(storesOf(g, 0)).toBe(workRules.start - workRules.cost.sandbags);
  const [w] = g.hold!.works;
  expect(bodyBlocked(w.x, w.z, w.y, 0.3, g.map)).toBe(true);
  expect(workStands(g, w)).toBe(true);
  // Nothing else fits in the same place.
  expect(workSite(g, g.localPlayer, order).reason).toBeTruthy();
  g.explode({ x: w.x + 1, y: w.y + 0.3, z: w.z }, g.players.at(-1)!.id, g.offensive!.attacker, artilleryExplosionProfile);
  expect(workStands(g, w)).toBe(false);
  expect(bodyBlocked(w.x, w.z, w.y, 0.3, g.map)).toBe(false);
});

test("a built gun is manned by a comrade when no player takes it", () => {
  const g = battle();
  expect(build(g, g.localPlayer, ready(g, "machineGun"))).toBe(true);
  const gun = [...g.emplacements.values()].find(isWorkGun)!;
  expect(gun.team).toBe(g.localPlayer.team);
  Object.assign(g.localPlayer, { x: gun.at.x + 9 });
  for (let i = 0; i < 25 * 30 && gun.operator === undefined; i++) g.stepPlayers(new Map([[0, idle()]]));
  expect(gun.operator).toBeGreaterThan(0);
});

test("wire goes down, and the aid post heals and brings men back sooner", () => {
  const g = battle(),
    p = g.localPlayer;
  const belts = g.map.wireBelts?.length ?? 0;
  expect(build(g, p, ready(g, "wire"))).toBe(true);
  expect(g.map.wireBelts).toHaveLength(belts + 1);
  expect(build(g, p, ready(g, "aidPost"))).toBe(true);
  p.hp = 40;
  for (let i = 0; i < 10 * 30; i++) g.stepPlayers(new Map([[0, idle()]]));
  expect(p.hp).toBeGreaterThan(80);
  const bot = g.players.find((q) => q.team === p.team && q.id !== 0)!;
  g.damage(bot, 500, g.players.at(-1)!.id, g.offensive!.attacker, { kind: "bullet", weapon: "Gew 98" });
  if (bot.downed) g.finishDowned(bot, "bled");
  g.stepPlayers(new Map([[0, idle()]]));
  expect(bot.respawnAt - g.tick).toBeLessThan(holdRules.respawnSeconds * 30 * 0.6);
});

test("nothing is built out of reach, in a wave, or without the stores", () => {
  const g = battle(),
    order = ready(g, "machineGun");
  expect(workSite(g, g.localPlayer, { ...order, x: order.x + 30 }).reason).toBe("Too far off");
  g.hold!.stores[0] = 5;
  expect(build(g, g.localPlayer, order)).toBe(false);
  g.hold!.stores[0] = 90;
  g.hold!.phase = "wave";
  expect(build(g, g.localPlayer, order)).toBe(false);
  expect(g.hold!.works).toHaveLength(0);
});

test("the wave comes early when every player calls for it", () => {
  const g = battle(2),
    call = { ...idle(), callWave: true };
  g.stepPlayers(new Map([[0, call]]));
  expect(g.hold).toMatchObject({ phase: "build", ready: [0] });
  g.stepPlayers(new Map([[1, call]]));
  expect(g.hold!.phase).toBe("wave");
});
