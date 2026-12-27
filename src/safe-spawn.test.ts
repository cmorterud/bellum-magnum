import { expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { groundHeight } from "./map";
import { hiddenFrontSpawn, justBack, safeSpawnRules, watchers } from "./safe-spawn";
import { Game } from "./simulation";
import { frontSpawn } from "./spawn-front";
import { springOffensiveMap } from "./spring-offensive-map";

const battle = () => {
  const g = new Game(new WorldCollision(springOffensiveMap), true, 90000, 5, undefined, {
    map: springOffensiveMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  g.tick = g.offensive!.zeroHour!.at + 300;
  return g;
};

test("a man comes back where the fewest enemies see him, and can't be hurt for his first seconds", () => {
  const g = battle(),
    side = g.players.filter((p) => p.team === "blue"),
    foes = g.players.filter((p) => p.team === "red");
  for (const q of foes) q.protectedUntil = 0;
  let better = 0;
  for (const p of side.slice(0, 12)) {
    p.hp = 0;
    const own = frontSpawn(g, p)!;
    // One enemy with a clear line on his usual place, the rest far off.
    foes.forEach((q, i) => Object.assign(q, i ? { hp: 0 } : { hp: 100, x: own.x + 25, z: own.z }));
    foes[0].y = groundHeight(foes[0].x, foes[0].z, g.map);
    const at = hiddenFrontSpawn(g, p)!;
    expect(watchers(g, p, at)).toBeLessThanOrEqual(watchers(g, p, own));
    if (watchers(g, p, at) < watchers(g, p, own)) better++;
    g.respawn(p);
    expect(p.protectedUntil).toBe(g.tick + safeSpawnRules.protectedTicks);
    expect(justBack(g, p)).toBe(true);
    g.tick++;
  }
  expect(better).toBeGreaterThan(0);
});

test("sight lines looked along in one tick are bounded, however many come back in it", () => {
  const g = battle();
  for (const p of g.players) p.protectedUntil = 0;
  let rays = 0;
  const ray = g.collision.ray.bind(g.collision);
  g.collision.ray = (a, b) => (rays++, ray(a, b));
  for (const p of g.players.filter((p) => p.team === "blue")) hiddenFrontSpawn(g, p);
  expect(rays).toBeLessThanOrEqual(safeSpawnRules.raysPerTick + g.teamSize);
});
