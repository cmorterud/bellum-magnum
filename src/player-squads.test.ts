import { expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { loadCoopBattle } from "./coop/maps";
import { battleSetup, seatSides } from "./coop/protocol";
import { mateDeploy, mateUnavailable, playerSquad, squadMates, squadSpawnRules } from "./player-squads";

it("groups each side's players in squads of four by seat", () => {
  expect([0, 2, 4, 6, 7, 8, 15, 16].map(playerSquad)).toEqual([0, 0, 0, 0, 0, 1, 1, 2]);
});

it("deploys a dead player beside a quiet squadmate, and at the rear when the mate is in a fight", async () => {
  const setup = battleSetup("spring-offensive");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const g = new Game(
    new WorldCollision(map),
    true,
    480 * 30,
    7,
    {},
    { map, humanPlayerIds: [0, 2, 1], teamSize: 32, humanTeam: setup.side, humanSides: seatSides(setup) },
  );
  const [me, mate, enemy] = [g.players[0], g.players[2], g.players[1]];
  expect(squadMates(g, me).map((q) => q.id)).toEqual([2]);
  expect(me.team).toBe(mate.team);
  expect(enemy.team).not.toBe(me.team);
  // The squadmate has gone well forward of the spawn, every enemy far away: he is quiet.
  const ahead = g.map.spawn[enemy.team];
  const k = 50 / Math.hypot(ahead.x - mate.x, ahead.z - mate.z);
  mate.x += (ahead.x - mate.x) * k;
  mate.z += (ahead.z - mate.z) * k;
  mate.lastHit = null;
  for (const q of g.players)
    if (q.team !== me.team) {
      q.x = mate.x + 300;
      q.z = mate.z;
    }
  expect(mateUnavailable(g, me, mate)).toBeNull();
  me.deployAt = mateDeploy(2);
  const respawn = (g as unknown as { respawn(p: unknown): void }).respawn.bind(g);
  respawn(me);
  expect(Math.hypot(me.x - mate.x, me.z - mate.z)).toBeLessThan(squadSpawnRules.behind + 4.5);
  // An enemy close by: nobody lands beside him.
  enemy.x = mate.x + 5;
  enemy.z = mate.z;
  expect(mateUnavailable(g, me, mate)).toBe("enemy close");
  respawn(me);
  expect(Math.hypot(me.x - mate.x, me.z - mate.z)).toBeGreaterThan(squadSpawnRules.enemyClear);
}, 60_000);
