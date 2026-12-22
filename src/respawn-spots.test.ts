import { expect, it } from "vitest";
import { respawnPlace, safestSpot } from "./respawn-spots";
import { railheadMap } from "./railhead-map";
import { bodyBlocked, groundHeight } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";

const spots = railheadMap.respawnSpots!;
const scene = (teamSize = 6) =>
  new Game(new WorldCollision(railheadMap), true, 3600, 12345, undefined, {
    map: railheadMap,
    humanPlayerIds: [],
    ambientArtillery: false,
    teamSize,
  });

it("starts everyone at the main spawn, then brings a side back away from the enemy", () => {
  const g = scene();
  const blue = g.players.filter((p) => p.team === "blue"),
    red = g.players.filter((p) => p.team === "red");
  expect(respawnPlace(g, blue[0])).toBeNull();
  // The enemy is all over the main spawn: come back in a corner.
  g.step(idle());
  for (const q of red) Object.assign(q, { x: spots.blue[0].x + 3, z: spots.blue[0].z - 3 });
  expect(safestSpot(g, "blue", spots.blue)).toBe(spots.blue[2]);
  // They follow him there: the far corner.
  for (const q of red) Object.assign(q, { x: spots.blue[2].x + 3, z: spots.blue[2].z - 3 });
  expect(safestSpot(g, "blue", spots.blue)).toBe(spots.blue[1]);
  // Nobody left alive to hide from: the main spawn.
  for (const q of red) q.hp = 0;
  expect(safestSpot(g, "blue", spots.blue)).toBe(spots.blue[0]);
});

it("finds a full side room to stand at every spot, out of walls and off each other", () => {
  const g = scene(16);
  g.step(idle());
  for (const team of ["blue", "red"] as const)
    for (const spot of spots[team]) {
      const side = g.players.filter((p) => p.team === team);
      for (const q of g.players) q.hp = 0;
      // One enemy by each of the other spots makes this one the safest.
      const enemies = g.players.filter((p) => p.team !== team);
      spots[team].filter((s) => s !== spot).forEach((s, i) => Object.assign(enemies[i], { hp: 100, x: s.x, z: s.z }));
      for (const p of side.slice(0, 8)) {
        const at = respawnPlace(g, p)!;
        expect(bodyBlocked(at.x, at.z, groundHeight(at.x, at.z, g.map), 0.4, g.map)).toBe(false);
        expect(Math.hypot(at.x - spot.x, at.z - spot.z)).toBeLessThan(3.1);
        for (const q of side) if (q !== p && q.hp > 0) expect(Math.hypot(q.x - at.x, q.z - at.z)).toBeGreaterThan(0.9);
        Object.assign(p, { ...at, hp: 100 });
      }
    }
});
