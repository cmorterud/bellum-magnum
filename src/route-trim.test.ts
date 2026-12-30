import { expect, test } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { walkWork } from "./map";
import { Game } from "./simulation";
import { firingPosition } from "./combat-rules";
import { WorldCollision } from "./collision-world";
import { pathfind, routeTrimReach, routesJoin, prepareNavigation } from "./navigation";
import { teamSpawn } from "./offensive";

const mode = (map: string, id: string) => battleModes(battlefields.find((m) => m.id === map)!).find((m) => m.id === id)!.map;

test("trimming a long route's first anchors costs a bounded number of ground samples", () => {
  // Nimy, capture the flag: with the route in view for 100 m over open ground
  // the trim walked the same line again for every anchor, up to 32,000
  // samples in one decision. Now it stops `routeTrimReach` out.
  const map = mode("village", "ctf");
  prepareNavigation(map);
  const g = new Game(new WorldCollision(map), true, 900, 1, undefined, { map, humanPlayerIds: [] });
  const blue = teamSpawn(g, "blue"),
    red = teamSpawn(g, "red");
  pathfind(blue, red, map, true);
  let worst = 0,
    routes = 0;
  for (let k = -3; k <= 3; k++)
    for (const [a, b] of [
      [blue, red],
      [red, blue],
    ]) {
      const from = { x: a.x, z: a.z + k * 9 },
        to = { x: b.x, z: b.z - k * 7 };
      const before = walkWork.samples;
      const route = pathfind(from, to, map, true);
      if (!route.length) continue;
      routes++;
      worst = Math.max(worst, walkWork.samples - before);
    }
  expect(routes).toBeGreaterThan(6);
  // The straight-line test, both nearest-node lookups and the trim together
  // (41,110 for one of these routes before).
  expect(worst).toBeLessThan(6000);
  expect(routeTrimReach).toBeLessThanOrEqual(40);
});

test("an attacker left on the home side once the first flag is won walks after the rest", () => {
  const map = mode("trenches", "default");
  const g = new Game(new WorldCollision(map), true, 900, 1, undefined, { map, humanPlayerIds: [], zeroHour: false });
  const o = g.offensive!,
    sign = o.attacker === "blue" ? 1 : -1;
  const p = g.players.find((q) => q.team === o.attacker)!;
  Object.assign(p, { x: -sign * 62, z: 10 });
  // For the first flag the side goes over from its front trench.
  expect(sign * firingPosition(g, p)!.x).toBeLessThan(0);
  // The last phase puts the attackers' spawn across no man's land. Too few to go over by
  // themselves, men who waited on the steps stood there for the rest of the battle (2026-12-30).
  o.phase = o.phases.length - 1;
  expect(sign * teamSpawn(g, o.attacker).x).toBeGreaterThan(0);
  expect(firingPosition(g, p)).toBeUndefined();
  // There is a way across for him, through the galleries.
  expect(routesJoin(p, [g.sectors[o.phases[o.phase][0]]], g.map)).toBe(true);
});
