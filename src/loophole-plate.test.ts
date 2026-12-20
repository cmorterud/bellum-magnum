import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { industrialMap, groundHeight, type MapDefinition } from "./map";
import { equipLoadout, type Loadout } from "./loadouts";
import { botWantsPlate, isPlate, layPlate, plateRules, proneEye } from "./loophole-plate";
import { grenadeExplosionProfile, replayDestruction, runtimeMap } from "./destruction";
import type { Event } from "./sim-types";

const map: MapDefinition = {
  ...industrialMap,
  scoring: "eliminations",
  boxes: [],
  spawn: { blue: { x: 0, z: 0 }, red: { x: 300, z: 300 } },
};
function scene(loadout: Loadout) {
  const world = new WorldCollision(map);
  const g = new Game(world, true, 6000, 12345, undefined, { wounds: false, map, teamSize: 2, humanPlayerIds: [0] });
  g.botSettings.engagementRange = 0;
  g.commandOverride = () => idle();
  const p = g.players[0];
  equipLoadout(p, loadout, "service");
  Object.assign(p, { x: 0, z: 0, y: groundHeight(0, 0, map), yaw: 0, protectedUntil: 0 });
  for (const q of g.players.slice(1)) Object.assign(q, { x: 200 + q.id, z: 200 });
  return { g, p };
}
const plates = (g: Game) => g.map.boxes.filter(isPlate);

test("a sniper's set-up key props a steel plate in front of him, once a life, square across his line of fire", () => {
  const { g, p } = scene("marksman");
  const events: Event[] = [];
  g.step({ ...idle(), yaw: 0.2, deployGun: true });
  events.push(...g.events);
  expect(p.plateLaid).toBe(true);
  expect(plates(g)).toHaveLength(4);
  // Facing -z (yaw 0, a little off): the plate runs along x, 0.75 m ahead.
  for (const b of plates(g)) expect(b.z).toBeCloseTo(-plateRules.ahead, 1);
  expect(Math.max(...plates(g).map((b) => b.w))).toBeCloseTo(plateRules.width, 5);
  expect(events.some((e) => e.type === "destruction" && e.change.kind === "plate" && e.change.shapes?.length === 4)).toBe(true);
  g.step({ ...idle(), deployGun: true });
  expect(plates(g)).toHaveLength(4);
});

test("rounds ring off the plate but pass the slit at a prone man's eye", () => {
  const { g } = scene("marksman");
  g.step({ ...idle(), deployGun: true });
  const ground = groundHeight(0, -plateRules.ahead, g.map);
  const shot = (y: number, x = 0) => g.collision.ray({ x, y: ground + y, z: -20 }, { x, y: ground + y, z: 2 });
  expect(proneEye()).toBeGreaterThan(plateRules.slitFrom);
  expect(proneEye()).toBeLessThan(plateRules.slitTo);
  expect(shot(proneEye())).toBe(1);
  for (const y of [0.15, 0.6, 0.75]) expect(shot(y), `${y} m`).toBeLessThan(1);
  // The posts close the slit at the ends.
  expect(shot(proneEye(), plateRules.width / 2 - 0.03)).toBeLessThan(1);
});

test("a new life's plate takes up the old one; riflemen have none", () => {
  const { g, p } = scene("marksman");
  g.step({ ...idle(), deployGun: true });
  const first = plates(g).map((b) => b.id);
  p.plateLaid = false;
  Object.assign(p, { x: 10, z: 10 });
  g.step({ ...idle(), deployGun: true });
  expect(plates(g)).toHaveLength(4);
  expect(plates(g).some((b) => first.includes(b.id))).toBe(false);
  const { g: other, p: rifleman } = scene("rifleman");
  other.step({ ...idle(), deployGun: true });
  expect(plates(other)).toHaveLength(0);
  expect(layPlate(other, rifleman)).toBeNull();
});

test("a grenade beside the plate knocks it over", () => {
  const { g } = scene("marksman");
  g.step({ ...idle(), deployGun: true });
  const at = { x: 0, y: groundHeight(0, -1.6, g.map) + 0.2, z: -1.6 };
  g.explode(at, -1, null, grenadeExplosionProfile);
  expect(plates(g).length).toBeLessThan(4);
});

test("a bot sniper lying still on a far target lays his plate toward it", () => {
  const { g, p } = scene("marksman");
  const t = g.players[1];
  Object.assign(t, { x: 0, z: -60, hp: 100 });
  Object.assign(p, { target: t.id, prone: true, vx: 0, vz: 0 });
  expect(botWantsPlate(g, p)).toBe(true);
  // Not for a near one, nor on the move.
  Object.assign(t, { z: -20 });
  expect(botWantsPlate(g, p)).toBe(false);
  Object.assign(t, { z: -60 });
  Object.assign(p, { vx: 2 });
  expect(botWantsPlate(g, p)).toBe(false);
});

test("a co-op page replaying the change puts up the same plate", () => {
  const { g, p } = scene("marksman");
  const change = layPlate(g, p)!;
  const page = runtimeMap(map);
  expect(replayDestruction(page, change)).toBe(true);
  expect(page.boxes.filter(isPlate).map((b) => [b.id, b.x, b.z, b.h, b.baseY])).toEqual(
    plates(g).map((b) => [b.id, b.x, b.z, b.h, b.baseY]),
  );
});
