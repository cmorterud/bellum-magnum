import { expect, test } from "vitest";
import { battlefields } from "../battlefields";
import { battleModes } from "../battle-modes";
import { rememberTarget, scoredTarget, targetCost, targetRules } from "./targets";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Soldier } from "../sim-types";

const map = battleModes(battlefields.find((m) => m.id === "verdun")!).find((m) => m.id === "domination")!.map;
// One blue soldier at the origin and red soldiers placed round him.
function scene(...at: [number, number][]) {
  const g = new Game(new WorldCollision(map), true, 9000, 3, undefined, { map, teamSize: 12, humanPlayerIds: [], ambientArtillery: false });
  const p = g.players.find((q) => q.team === "blue")!;
  Object.assign(p, { x: 0, z: 0, target: -1 });
  const reds = g.players.filter((q) => q.team === "red").slice(0, at.length);
  reds.forEach((q, k) =>
    Object.assign(q, { x: at[k][0], z: at[k][1], target: -1, hp: 100, weapon: "serviceRifle", mountedGun: undefined }),
  );
  for (const q of g.players) if (q !== p && !reds.includes(q)) Object.assign(q, { x: 500, z: 500, target: -1 });
  g.sectors.forEach((s) => (s.owner = null));
  const ranged = () => reds.map((q) => ({ q, d: Math.hypot(q.x, q.z) }));
  return { g, p, reds, ranged };
}
const aimAt = (q: Soldier, p: Soldier) => {
  q.command.aim = true;
  q.yaw = Math.atan2(p.x - q.x, q.z - p.z);
};
const seen = () => true;

test("a fresh choice goes to the man aiming at the soldier over a nearer man who is not", () => {
  const { g, p, reds, ranged } = scene([10, 0], [20, 0]);
  aimAt(reds[1], p);
  expect(scoredTarget(g, p, ranged(), undefined, seen)).toBe(reds[1]);
});

test("a man in the sights is kept unless another is clearly better", () => {
  const { g, p, reds, ranged } = scene([20, 0], [14, 0]);
  p.target = reds[0].id;
  // Six metres nearer is not enough to change men.
  expect(scoredTarget(g, p, ranged(), reds[0], seen)).toBe(reds[0]);
  // A machine gun aiming at him is.
  aimAt(reds[1], p);
  reds[1].weapon = "machineGun";
  expect(scoredTarget(g, p, ranged(), reds[0], seen)).toBe(reds[1]);
  // A man out of sight is not kept.
  expect(scoredTarget(g, p, ranged(), reds[0], (q) => q !== reds[0])).toBe(reds[1]);
});

test("fire spreads: a fresh choice avoids a man several comrades already shoot", () => {
  const { g, p, reds, ranged } = scene([10, 0], [14, 0]);
  const mates = g.players.filter((q) => q.team === "blue" && q !== p).slice(0, 3);
  for (const m of mates) m.target = reds[0].id;
  g.tick++;
  expect(targetCost(g, p, reds[0])).toBeGreaterThan(targetCost(g, p, reds[1]));
  expect(scoredTarget(g, p, ranged(), undefined, seen)).toBe(reds[1]);
});

test("taking back a man lost a moment ago keeps the moment he was first spotted", () => {
  const { g, p, reds } = scene([10, 0]);
  p.spottedAt = 100;
  g.tick = 140;
  expect(rememberTarget(g, p, reds[0].id, -1)).toBeUndefined();
  g.tick += targetRules.reacquireTicks - 5;
  expect(rememberTarget(g, p, -1, reds[0].id)).toBe(100);
  // Long after, he is a fresh sighting.
  p.spottedAt = g.tick;
  rememberTarget(g, p, reds[0].id, -1);
  g.tick += targetRules.reacquireTicks + 5;
  expect(rememberTarget(g, p, -1, reds[0].id)).toBeUndefined();
});
