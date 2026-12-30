import { expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { sawmillMap } from "./sawmill-map";
import { groundHeight } from "./map";
import { board, leave, seatsOn, toWorld, type SeatName, type Sidecar } from "./sidecar";
import { sectionRideRules } from "./section-ride";
import { Game } from "./simulation";
import type { Soldier } from "./sim-types";

// The player on foot by his side's machine in its shed, his men about him and nobody to fight.
function valley(solo = false, teamSize = 8) {
  const map = sawmillMap;
  const g = new Game(new WorldCollision(map), true, 480 * 30, 3, undefined, { map, teamSize, ambientArtillery: false });
  const p = g.players[0];
  g.step(idle());
  for (const q of g.players) if (q.team !== p.team) Object.assign(q, { hp: 0, respawnAt: Infinity });
  const bike = g.sidecars.list.find((b) => b.team === p.team && !!b.solo === solo)!;
  const beside = (q: Soldier, f: number, s: number) => {
    const at = toWorld(bike, f, s);
    Object.assign(q, { ...at, y: groundHeight(at.x, at.z, map), yaw: bike.yaw });
  };
  beside(p, 0, -3);
  // His section forms once he stirs.
  for (let i = 0; i < 12; i++) g.step({ ...idle(), yaw: p.yaw + i * 0.03 });
  const men = g.sections[0].men.map((m) => g.players[m.id]);
  // Nobody else gets in first.
  for (const seat of seatsOn(bike)) if (bike.seats[seat] !== undefined) leave(g, g.players[bike.seats[seat]!]);
  for (const q of g.players)
    if (q.team === p.team && q !== p && !men.includes(q)) Object.assign(q, { hp: 0, respawnAt: Infinity, sidecar: undefined });
  men.forEach((q, i) => beside(q, -4 - i, i % 2 ? 1.5 : -1.5));
  return { g, p, bike, men };
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}, until = () => false) => {
  for (let i = 0; i < ticks && !until(); i++) g.step({ ...idle(), yaw: g.players[0].yaw, ...c });
};
const mates = (g: Game, bike: Sidecar) =>
  (Object.entries(bike.seats) as [SeatName, number][]).filter(([, id]) => id !== 0 && g.players[id].sidecar === bike.id).map(([s]) => s);

test("his men take the gun and the seat beside him, ride along and get out when he does", () => {
  const { g, p, bike, men } = valley();
  expect(men.length).toBe(4);
  run(g, 30);
  expect(mates(g, bike)).toEqual([]);
  board(g, bike, p, "driver");
  run(g, 90, {}, () => mates(g, bike).length === 2);
  expect(mates(g, bike).sort()).toEqual(["gunner", "pillion"]);
  const from = { x: bike.x, z: bike.z };
  run(g, 60, { drive: { throttle: 1, turn: 0 } });
  expect(Math.hypot(bike.x - from.x, bike.z - from.z)).toBeGreaterThan(8);
  expect(mates(g, bike)).toHaveLength(2);
  // Parked, they sit tight for as long as he does.
  run(g, 90, { drive: { throttle: -1, turn: 0 } }, () => bike.speed < 0.4);
  run(g, 60);
  expect(mates(g, bike)).toHaveLength(2);
  leave(g, p);
  run(g, 60);
  expect(mates(g, bike)).toEqual([]);
});

test("with him at the gun one of them takes the wheel and drives for the flag", () => {
  const { g, p, bike } = valley();
  const flag = g.ctf!.flags.find((f) => f.team !== p.team)!.home,
    far = Math.hypot(bike.x - flag.x, bike.z - flag.z);
  board(g, bike, p, "gunner");
  run(g, 90, {}, () => bike.seats.driver !== undefined);
  expect(bike.seats.driver).toBeDefined();
  run(g, 12 * 30);
  expect(Math.hypot(bike.x - flag.x, bike.z - flag.z)).toBeLessThan(far - 40);
  expect(p.sidecar).toBe(bike.id);
  expect(mates(g, bike).sort()).toEqual(["driver", "pillion"]);
  // He jumps off: the car pulls up and they follow him.
  leave(g, p);
  p.hp = 100;
  run(g, 150);
  expect(mates(g, bike)).toEqual([]);
});

test("one rides behind him on the motorcycle", () => {
  const { g, p, bike } = valley(true);
  board(g, bike, p, "driver");
  run(g, 90, {}, () => mates(g, bike).length > 0);
  expect(mates(g, bike)).toEqual(["pillion"]);
});

test("sent somewhere else, they stay out of the car, or get out of it", () => {
  const { g, p, bike } = valley();
  const order = { kind: "hold" as const, x: bike.x, z: bike.z - 4, yaw: 0 };
  g.sections[0].order = order;
  board(g, bike, p, "driver");
  run(g, 90);
  expect(mates(g, bike)).toEqual([]);
  g.sections[0].order = { kind: "form" };
  run(g, 150, {}, () => mates(g, bike).length === 2);
  expect(mates(g, bike)).toHaveLength(2);
  g.sections[0].order = order;
  run(g, 60);
  expect(mates(g, bike)).toEqual([]);
});

test("they leave the wheel to another player close by, and never board a car on the move", () => {
  // Sixteen a side, or two players would have no section each.
  const { g, p, bike, men } = valley(false, 16);
  const friend = men[3];
  g.humanPlayerIds.push(friend.id);
  board(g, bike, p, "gunner");
  for (let i = 0; i < 60; i++) g.stepPlayers(new Map([0, friend.id].map((id) => [id, { ...idle(), yaw: g.players[id].yaw }])));
  expect(g.sections[0].men.length).toBeGreaterThan(1);
  expect(mates(g, bike)).toEqual(["pillion"]);
  const other = valley();
  board(other.g, other.bike, other.p, "driver");
  other.bike.speed = sectionRideRules.slow + 3;
  run(other.g, 3, { drive: { throttle: 1, turn: 0 } });
  expect(mates(other.g, other.bike)).toEqual([]);
});

// Two players on a side of eight have no section: the bots about them ride along.
function pair() {
  const v = valley(),
    friend = v.men[3];
  v.g.humanPlayerIds.push(friend.id);
  const both = (ticks: number, mine: Partial<Command> = {}, until = () => false) => {
    for (let i = 0; i < ticks && !until(); i++)
      v.g.stepPlayers(new Map([0, friend.id].map((id) => [id, { ...idle(), yaw: v.g.players[id].yaw, ...(id ? {} : mine) }])));
  };
  both(12);
  return { ...v, friend, both, bots: () => mates(v.g, v.bike).filter((s) => v.bike.seats[s] !== friend.id) };
}

test("two players who share a small side have bots ride along, and out again after them", () => {
  const { g, p, bike, friend, both, bots } = pair();
  expect(g.sections[0]?.men ?? []).toHaveLength(0);
  board(g, bike, p, "driver");
  board(g, bike, friend, "gunner");
  both(150, {}, () => bots().length > 0);
  expect(bots()).toEqual(["pillion"]);
  both(60, { drive: { throttle: 1, turn: 0 } });
  expect(bots()).toEqual(["pillion"]);
  both(90, { drive: { throttle: -1, turn: 0 } }, () => bike.speed < 0.4);
  leave(g, p);
  both(45);
  // One player is still aboard, so he stays, and may take the wheel once nobody else wants it.
  expect(bots().length).toBeGreaterThan(0);
  leave(g, friend);
  // By the shed he may set off on a raid of his own later; first he gets out.
  both(60, {}, () => bots().length === 0);
  expect(bots()).toEqual([]);
});

test("a seat is kept for a player on foot by the car, and filled once he goes off", () => {
  const { g, p, bike, friend, both, bots } = pair();
  board(g, bike, p, "driver");
  both(150);
  // The gun is his.
  expect(bots()).toEqual(["pillion"]);
  Object.assign(friend, { x: friend.x - 25, z: friend.z });
  g.players
    .filter((q) => q.hp > 0 && q.team === p.team && q.sidecar === undefined && q !== friend)
    .forEach((q, i) => {
      const at = toWorld(bike, 0, -2.5 - i);
      Object.assign(q, { ...at, y: groundHeight(at.x, at.z, g.map) });
    });
  both(150, {}, () => bots().length === 2);
  expect(bots().sort()).toEqual(["gunner", "pillion"]);
});
