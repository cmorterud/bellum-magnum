import { expect, test } from "vitest";
import { Game, TestCollision, idle, type Command } from "./simulation";
import { sawmillMap } from "./sawmill-map";
import { seatAt, sidecarRules, rideOf, toWorld } from "./sidecar";
import { groundHeight } from "./map";

function valley() {
  const map = sawmillMap;
  const g = new Game(new TestCollision(map), true, 480 * 30, 3, undefined, { map, teamSize: 8, ambientArtillery: false });
  // Everyone else stands still, out of the way.
  g.commandOverride = () => idle();
  g.step(idle());
  const p = g.players[0];
  const bike = g.sidecars.list.find((b) => b.team === p.team)!;
  for (const q of g.players) if (q !== p) Object.assign(q, { x: q.team === "blue" ? -158 : 158, z: q.teamIndex * 1.5 - 6 });
  return { g, p, bike };
}
const step = (g: Game, c: Partial<Command>, n = 1) => { for (let i = 0; i < n; i++) g.step({ ...idle(), yaw: g.players[0].yaw, ...c }); };

test("each side's motorcycle stands at its shed", () => {
  const { g } = valley();
  expect(g.sidecars.list.map((b) => b.team).sort()).toEqual(["blue", "red"]);
  for (const b of g.sidecars.list) expect(Math.abs(b.y - groundHeight(b.x, b.z, g.map))).toBeLessThan(0.5);
});

test("a soldier climbs on with Interact, drives off fast along the road and climbs off again", () => {
  const { g, p, bike } = valley();
  const at = toWorld(bike, 0.1, -0.9);
  Object.assign(p, { ...at, y: groundHeight(at.x, at.z, g.map), yaw: bike.yaw });
  step(g, { interact: true });
  expect(rideOf(g, p)?.seat).toBe("driver");
  const start = { x: bike.x, z: bike.z };
  step(g, { interact: false, drive: { throttle: 1, turn: 0 } }, 60);
  const moved = Math.hypot(bike.x - start.x, bike.z - start.z);
  expect(moved).toBeGreaterThan(8);
  expect(bike.speed).toBeGreaterThan(6);
  // The rider goes with it.
  expect(Math.hypot(p.x - bike.x, p.z - bike.z)).toBeLessThan(0.5);
  // Brake to a stop and climb off.
  // Brake until it stops: held on, the brake becomes reverse.
  for (let i = 0; i < 60 && bike.speed > 0.3; i++) step(g, { drive: { throttle: -1, turn: 0 } });
  step(g, { drive: { throttle: 0, turn: 0 } }, 10);
  expect(Math.abs(bike.speed)).toBeLessThan(0.5);
  step(g, { interact: true });
  expect(p.sidecar).toBeUndefined();
  expect(Math.hypot(p.x - bike.x, p.z - bike.z)).toBeGreaterThan(0.8);
});

test("a wrecked machine throws its riders and a new one stands at the shed later", () => {
  const { g, p, bike } = valley();
  const at = seatAt(bike, "pillion");
  Object.assign(p, { x: at.x, z: at.z - 0.5, y: groundHeight(at.x, at.z, g.map) });
  step(g, { interact: true });
  expect(p.sidecar).toBe(bike.id);
  bike.hp = 1;
  const enemy = g.players.find((q) => q.team !== p.team)!;
  g.projectiles.push({ id: 999, actor: enemy.id, team: enemy.team, x: bike.x, y: bike.y + 3, z: bike.z, vx: 0, vy: -288, vz: 0, remaining: 50, bornAt: g.tick, damage: 100 });
  step(g, {}, 2);
  expect(bike.state).toBe("wreck");
  expect(p.sidecar).toBeUndefined();
  step(g, {}, sidecarRules.respawnSeconds * 30 + 2);
  const fresh = g.sidecars.list.filter((b) => b.team === p.team);
  expect(fresh).toHaveLength(1);
  expect(fresh[0].state).toBe("ready");
  expect(fresh[0].id).not.toBe(bike.id);
});
