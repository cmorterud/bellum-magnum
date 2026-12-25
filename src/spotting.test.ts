import { expect, it } from "vitest";
import { CoopRoom } from "./coop/room";
import { loadCoopBattle } from "./coop/maps";
import { battleSetup, type Input } from "./coop/protocol";
import { idle } from "./command";
import { spotFrom, spotRules, spotShowing } from "./spotting";

it("spots the enemy near the crosshair, else marks the place the sights rest on, and shows it to the squad", async () => {
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const room = new CoopRoom(["rifleman", "rifleman", "rifleman"], 120, setup, map);
  const g = room.game,
    me = g.players[0],
    mate = g.players[2];
  expect(mate.team).toBe(me.team);
  const enemy = g.players.find((q) => q.team !== me.team)!;
  // Put an enemy 20 m in front of me on open ground: same height, clear line.
  for (const q of g.players)
    if (q.team !== me.team) {
      q.x = me.x + 200;
      q.z = me.z + 200;
    }
  // An enemy 15 m away in the first direction with a clear line from my eye.
  const eye = { x: me.x, y: me.y + 1.5, z: me.z };
  let yaw = 0;
  for (let i = 0; i < 64; i++) {
    yaw = (i / 64) * Math.PI * 2;
    enemy.x = me.x + Math.sin(yaw) * 15;
    enemy.z = me.z - Math.cos(yaw) * 15;
    enemy.y = me.y;
    if (g.collision.ray(eye, { x: enemy.x, y: enemy.y + 1.2, z: enemy.z }) >= 0.99) break;
  }
  expect(g.collision.ray(eye, { x: enemy.x, y: enemy.y + 1.2, z: enemy.z })).toBeGreaterThanOrEqual(0.99);
  const pitch = Math.atan2(1.2 - 1.5, 15);
  expect(spotFrom(g, me, yaw, pitch)?.enemy).toBe(enemy.id);
  // A little off the crosshair still counts; well off it does not.
  expect(spotFrom(g, me, yaw + spotRules.cone * 0.5, pitch)?.enemy).toBe(enemy.id);
  expect(spotFrom(g, me, yaw + spotRules.cone * 3, pitch)?.enemy).toBeUndefined();
  // Nobody points out a man he can't see for smoke.
  g.smokeClouds.push({
    id: 1,
    actor: enemy.id,
    team: enemy.team,
    x: (me.x + enemy.x) / 2,
    y: me.y + 1.2,
    z: (me.z + enemy.z) / 2,
    bornAt: g.tick - 100,
    expiresAt: g.tick + 300,
  });
  expect(spotFrom(g, me, yaw, pitch)?.enemy).toBeUndefined();
  g.smokeClouds = [];
  // Looking down at the ground: a place, never an enemy.
  enemy.x = me.x + 200;
  const place = spotFrom(g, me, yaw, -0.6);
  expect(place?.enemy).toBeUndefined();
  expect(place && Math.hypot(place.at.x - me.x, place.at.z - me.z)).toBeLessThan(6);
  // Through the room: the press shows in the snapshot for a while, then goes.
  const input: Input = { type: "input", sequence: 1, command: { ...idle(), yaw, pitch: -0.6 }, spot: true };
  room.input(0, input, 0);
  room.step(0);
  const shown = room.snapshot().spots?.[0];
  expect(shown).toBeTruthy();
  expect(spotShowing(shown, g.tick + spotRules.placeTicks)).toBe(false);
}, 60_000);
